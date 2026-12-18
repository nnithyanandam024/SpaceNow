package com.spacenow.service;

import com.spacenow.domain.*;
import com.spacenow.dto.BookingDtos;
import com.spacenow.dto.StaffAdminDtos;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.exception.ApiExceptions.ConflictException;
import com.spacenow.exception.ApiExceptions.NotFoundException;
import com.spacenow.repository.*;
import com.spacenow.security.HmacQrService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class StaffService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final BookingRepository bookingRepository;
    private final ResourceRepository resourceRepository;
    private final VenueRepository venueRepository;
    private final PaymentRepository paymentRepository;
    private final VerificationLogRepository verificationLogRepository;
    private final HmacQrService hmacQrService;

    public StaffService(
            BookingRepository bookingRepository,
            ResourceRepository resourceRepository,
            VenueRepository venueRepository,
            PaymentRepository paymentRepository,
            VerificationLogRepository verificationLogRepository,
            HmacQrService hmacQrService
    ) {
        this.bookingRepository = bookingRepository;
        this.resourceRepository = resourceRepository;
        this.venueRepository = venueRepository;
        this.paymentRepository = paymentRepository;
        this.verificationLogRepository = verificationLogRepository;
        this.hmacQrService = hmacQrService;
    }

    @Transactional
    public StaffAdminDtos.VerifyQrResponse verifyQr(UUID staffId, StaffAdminDtos.VerifyQrRequest request) {
        BookingRecord booking = bookingRepository.findByCodeOrVehicle(request.bookingCode())
                .orElse(null);

        if (booking == null) {
            logAttempt(null, staffId, "ENTRY_SCAN", "FAILED", "Booking not found for " + request.bookingCode());
            return new StaffAdminDtos.VerifyQrResponse(false, "REJECTED", "No active booking found.", null);
        }

        if (!hmacQrService.verify(
                booking.bookingCode(),
                booking.resourceId(),
                booking.startTime(),
                booking.endTime(),
                request.qrSignature()
        )) {
            logAttempt(booking.id(), staffId, "ENTRY_SCAN", "REJECTED", "Invalid HMAC QR signature for " + booking.bookingCode());
            return new StaffAdminDtos.VerifyQrResponse(false, "REJECTED", "Invalid or tampered QR signature.", null);
        }

        OffsetDateTime now = OffsetDateTime.now();
        if (booking.status() == BookingStatus.CANCELLED) {
            logAttempt(booking.id(), staffId, "ENTRY_SCAN", "FAILED", "Booking was cancelled.");
            return new StaffAdminDtos.VerifyQrResponse(false, "REJECTED", "Booking was cancelled.", BookingService.toResponse(booking));
        }
        if (booking.status() == BookingStatus.COMPLETED) {
            logAttempt(booking.id(), staffId, "ENTRY_SCAN", "FAILED", "Ticket already used & completed.");
            return new StaffAdminDtos.VerifyQrResponse(false, "REJECTED", "Ticket already completed.", BookingService.toResponse(booking));
        }

        if (booking.status() == BookingStatus.CONFIRMED || booking.status() == BookingStatus.HELD) {
            OffsetDateTime earlyBuffer = booking.startTime().minusMinutes(30);
            if (now.isBefore(earlyBuffer)) {
                logAttempt(booking.id(), staffId, "ENTRY_SCAN", "FAILED", "Arrival too early.");
                return new StaffAdminDtos.VerifyQrResponse(false, "REJECTED", "Too early for scheduled entry window.", BookingService.toResponse(booking));
            }
            if (now.isAfter(booking.endTime())) {
                logAttempt(booking.id(), staffId, "ENTRY_SCAN", "EXPIRED", "Booking window expired.");
                return new StaffAdminDtos.VerifyQrResponse(false, "EXPIRED", "Booking window has expired.", BookingService.toResponse(booking));
            }

            bookingRepository.updateStatus(booking.id(), BookingStatus.CHECKED_IN, now, null);
            updateResourceStatus(booking.resourceId(), ResourceStatus.OCCUPIED);
            logAttempt(booking.id(), staffId, "ENTRY_SCAN", "SUCCESS", "Verified entry for " + booking.bookingCode());

            BookingRecord updated = bookingRepository.findById(booking.id()).orElseThrow();
            return new StaffAdminDtos.VerifyQrResponse(true, "ENTRY_SCAN", "Entry verified.", BookingService.toResponse(updated));
        }

        if (booking.status() == BookingStatus.CHECKED_IN) {
            bookingRepository.updateStatus(booking.id(), BookingStatus.COMPLETED, null, now);
            updateResourceStatus(booking.resourceId(), ResourceStatus.AVAILABLE);
            logAttempt(booking.id(), staffId, "EXIT_SCAN", "SUCCESS", "Verified exit for " + booking.bookingCode());

            BookingRecord updated = bookingRepository.findById(booking.id()).orElseThrow();
            return new StaffAdminDtos.VerifyQrResponse(true, "EXIT_SCAN", "Exit verified.", BookingService.toResponse(updated));
        }

        return new StaffAdminDtos.VerifyQrResponse(false, "REJECTED", "Unsupported booking state.", BookingService.toResponse(booking));
    }

    @Transactional
    public BookingDtos.BookingResponse createManualBooking(UUID staffId, StaffAdminDtos.ManualBookingRequest request) {
        ResourceEntity resource = resourceRepository.findByIdWithOptimisticLock(request.resourceId())
                .orElseThrow(() -> new NotFoundException("Resource not found."));
        if (resource.getStatus() == ResourceStatus.MAINTENANCE) {
            throw new ConflictException("Resource is under maintenance.");
        }

        VenueSummaryDto venue = venueRepository.findVenueById(resource.getVenueId())
                .orElseThrow(() -> new NotFoundException("Venue not found."));

        int hours = request.durationHours() != null && request.durationHours() > 0 ? request.durationHours() : 2;
        OffsetDateTime start = OffsetDateTime.now();
        OffsetDateTime end = start.plusHours(hours);
        BigDecimal amount = venue.baseHourlyRate().multiply(BigDecimal.valueOf(hours));

        String bookingCode = "SPOT-" + (10000 + RANDOM.nextInt(90000));
        String qrSignature = hmacQrService.sign(bookingCode, resource.getId(), start, end);

        BookingRecord saved;
        try {
            saved = bookingRepository.insertBooking(
                    bookingCode,
                    staffId,
                    resource.getId(),
                    request.vehicleNumber().trim().toUpperCase(),
                    "MANUAL_SPOT",
                    null,
                    start,
                    end,
                    amount,
                    BookingStatus.CHECKED_IN,
                    qrSignature,
                    start
            );
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Resource is already booked for this window.");
        }

        resource.setStatus(ResourceStatus.OCCUPIED);
        resourceRepository.save(resource);

        PaymentEntity payment = new PaymentEntity();
        payment.setBookingId(saved.id());
        payment.setAmount(amount);
        payment.setPaymentMethod(request.paymentMethod() != null ? request.paymentMethod().trim().toUpperCase() : "CASH");
        payment.setPaymentStatus("COMPLETED");
        payment.setCollectedByStaffId(staffId);
        payment.setTransactionId("TXN-ST-" + System.currentTimeMillis() + "-" + (1000 + RANDOM.nextInt(9000)));
        paymentRepository.save(payment);

        logAttempt(saved.id(), staffId, "MANUAL_SPOT", "SUCCESS", "Walk-in spot booked: " + bookingCode);
        return BookingService.toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<BookingDtos.BookingResponse> listRecentBookings() {
        return bookingRepository.findRecentBookings(50).stream()
                .map(BookingService::toResponse)
                .toList();
    }

    @Transactional
    public BookingDtos.BookingResponse checkInBooking(UUID staffId, UUID bookingId) {
        BookingRecord booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new NotFoundException("Booking not found."));
        OffsetDateTime now = OffsetDateTime.now();
        bookingRepository.updateStatus(bookingId, BookingStatus.CHECKED_IN, now, null);
        updateResourceStatus(booking.resourceId(), ResourceStatus.OCCUPIED);
        logAttempt(bookingId, staffId, "ENTRY_SCAN", "SUCCESS", "Staff check-in for " + booking.bookingCode());
        return BookingService.toResponse(bookingRepository.findById(bookingId).orElseThrow());
    }

    @Transactional
    public BookingDtos.BookingResponse checkOutBooking(UUID staffId, UUID bookingId) {
        BookingRecord booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new NotFoundException("Booking not found."));
        OffsetDateTime now = OffsetDateTime.now();
        bookingRepository.updateStatus(bookingId, BookingStatus.COMPLETED, null, now);
        updateResourceStatus(booking.resourceId(), ResourceStatus.AVAILABLE);
        logAttempt(bookingId, staffId, "EXIT_SCAN", "SUCCESS", "Staff check-out for " + booking.bookingCode());
        return BookingService.toResponse(bookingRepository.findById(bookingId).orElseThrow());
    }

    private void updateResourceStatus(UUID resourceId, ResourceStatus status) {
        resourceRepository.findById(resourceId).ifPresent(res -> {
            res.setStatus(status);
            resourceRepository.save(res);
        });
    }

    private void logAttempt(UUID bookingId, UUID staffId, String action, String status, String remarks) {
        VerificationLogEntity log = new VerificationLogEntity();
        log.setBookingId(bookingId);
        log.setVerifiedByStaffId(staffId);
        log.setAction(action);
        log.setStatus(status);
        log.setRemarks(remarks != null && remarks.length() > 255 ? remarks.substring(0, 255) : remarks);
        verificationLogRepository.save(log);
    }
}
