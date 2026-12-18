package com.spacenow.service;

import com.spacenow.domain.*;
import com.spacenow.dto.BookingDtos;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.exception.ApiExceptions.*;
import com.spacenow.repository.*;
import com.spacenow.security.HmacQrService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class BookingService {

    private static final String CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final BookingRepository bookingRepository;
    private final ResourceRepository resourceRepository;
    private final VenueRepository venueRepository;
    private final PaymentRepository paymentRepository;
    private final VerificationLogRepository verificationLogRepository;
    private final HoldService holdService;
    private final HmacQrService hmacQrService;
    private final ApplicationEventPublisher eventPublisher;

    public BookingService(
            BookingRepository bookingRepository,
            ResourceRepository resourceRepository,
            VenueRepository venueRepository,
            PaymentRepository paymentRepository,
            VerificationLogRepository verificationLogRepository,
            HoldService holdService,
            HmacQrService hmacQrService,
            ApplicationEventPublisher eventPublisher
    ) {
        this.bookingRepository = bookingRepository;
        this.resourceRepository = resourceRepository;
        this.venueRepository = venueRepository;
        this.paymentRepository = paymentRepository;
        this.verificationLogRepository = verificationLogRepository;
        this.holdService = holdService;
        this.hmacQrService = hmacQrService;
        this.eventPublisher = eventPublisher;
    }

    public BookingDtos.HoldResponse holdResource(UUID userId, BookingDtos.HoldRequest request) {
        validateTimeRange(request.startTime(), request.endTime());

        ResourceEntity resource = resourceRepository.findById(request.resourceId())
                .orElseThrow(() -> new NotFoundException("Resource not found."));
        if (resource.getStatus() == ResourceStatus.MAINTENANCE) {
            throw new ConflictException("Resource is under maintenance.");
        }
        if (bookingRepository.hasActiveOverlap(request.resourceId(), request.startTime(), request.endTime())) {
            throw new ConflictException("Resource is already booked for the selected time window.");
        }

        String holdToken = holdService.acquireHold(
                request.resourceId(),
                userId,
                request.startTime(),
                request.endTime()
        );

        return new BookingDtos.HoldResponse(
                holdToken,
                request.resourceId(),
                request.startTime(),
                request.endTime(),
                holdService.getHoldTtlSeconds()
        );
    }

    @Transactional
    public BookingDtos.BookingResponse confirmBooking(
            UUID userId,
            String idempotencyKey,
            BookingDtos.ConfirmBookingRequest request
    ) {
        validateTimeRange(request.startTime(), request.endTime());

        if (idempotencyKey != null && !idempotencyKey.isBlank()) {
            var existing = bookingRepository.findByIdempotencyKey(idempotencyKey.trim());
            if (existing.isPresent()) {
                BookingRecord record = existing.get();
                if (!record.userId().equals(userId)) {
                    throw new ConflictException("Idempotency-Key belongs to another user.");
                }
                return toResponse(record);
            }
        }

        ResourceEntity resource = resourceRepository.findByIdWithOptimisticLock(request.resourceId())
                .orElseThrow(() -> new NotFoundException("Resource not found."));
        if (resource.getStatus() == ResourceStatus.MAINTENANCE) {
            throw new ConflictException("Resource is under maintenance.");
        }

        if (request.holdToken() != null && !request.holdToken().isBlank()) {
            holdService.validateAndConsumeHold(
                    request.resourceId(),
                    userId,
                    request.holdToken(),
                    request.startTime(),
                    request.endTime()
            );
        } else {
            String transientHold = holdService.acquireHold(
                    request.resourceId(),
                    userId,
                    request.startTime(),
                    request.endTime()
            );
            holdService.validateAndConsumeHold(
                    request.resourceId(),
                    userId,
                    transientHold,
                    request.startTime(),
                    request.endTime()
            );
        }

        VenueSummaryDto venue = venueRepository.findVenueById(resource.getVenueId())
                .orElseThrow(() -> new NotFoundException("Venue not found."));

        BigDecimal amount = calculatePrice(venue.baseHourlyRate(), resource.getResourceType(), request.startTime(), request.endTime());
        String bookingCode = generateBookingCode("SN");
        String qrSignature = hmacQrService.sign(bookingCode, resource.getId(), request.startTime(), request.endTime());

        BookingRecord saved;
        try {
            saved = bookingRepository.insertBooking(
                    bookingCode,
                    userId,
                    resource.getId(),
                    request.vehicleNumber() != null ? request.vehicleNumber().trim().toUpperCase() : null,
                    "ONLINE",
                    idempotencyKey != null && !idempotencyKey.isBlank() ? idempotencyKey.trim() : null,
                    request.startTime(),
                    request.endTime(),
                    amount,
                    BookingStatus.CONFIRMED,
                    qrSignature,
                    null
            );
        } catch (DataIntegrityViolationException ex) {
            throw new ConflictException("Resource is already booked for the selected time range.");
        }

        PaymentEntity payment = new PaymentEntity();
        payment.setBookingId(saved.id());
        payment.setAmount(amount);
        payment.setPaymentMethod(request.paymentMethod() != null && !request.paymentMethod().isBlank()
                ? request.paymentMethod().trim().toUpperCase() : "UPI");
        payment.setPaymentStatus("SUCCESS");
        payment.setTransactionId("TXN-" + System.currentTimeMillis() + "-" + (1000 + RANDOM.nextInt(9000)));
        paymentRepository.save(payment);

        eventPublisher.publishEvent(new BookingConfirmedEvent(
                saved.id(),
                saved.bookingCode(),
                saved.userId(),
                saved.resourceId(),
                saved.amount(),
                saved.startTime(),
                saved.endTime()
        ));

        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<BookingDtos.BookingResponse> getUserBookings(UUID userId) {
        return bookingRepository.findByUserId(userId).stream()
                .map(BookingService::toResponse)
                .toList();
    }

    @Transactional
    public BookingDtos.BookingResponse cancelBooking(UUID userId, Role role, UUID bookingId) {
        BookingRecord booking = bookingRepository.findById(bookingId)
                .orElseThrow(() -> new NotFoundException("Booking not found."));

        if (role != Role.ADMIN && role != Role.STAFF && !booking.userId().equals(userId)) {
            throw new ForbiddenException("You do not have permission to cancel this booking.");
        }
        if (booking.status() == BookingStatus.CANCELLED) {
            throw new BadRequestException("Booking is already cancelled.");
        }
        if (booking.status() == BookingStatus.COMPLETED) {
            throw new BadRequestException("Completed bookings cannot be cancelled.");
        }

        bookingRepository.updateStatus(bookingId, BookingStatus.CANCELLED, null, null);

        resourceRepository.findById(booking.resourceId()).ifPresent(res -> {
            if (res.getStatus() == ResourceStatus.OCCUPIED || res.getStatus() == ResourceStatus.HELD) {
                res.setStatus(ResourceStatus.AVAILABLE);
                resourceRepository.save(res);
            }
        });

        paymentRepository.findByBookingId(bookingId).ifPresent(payment -> {
            payment.setPaymentStatus("REFUNDED");
            paymentRepository.save(payment);
        });

        VerificationLogEntity log = new VerificationLogEntity();
        log.setBookingId(bookingId);
        log.setAction("SLOT_CANCELLED");
        log.setStatus("SUCCESS");
        log.setRemarks("Booking " + booking.bookingCode() + " cancelled.");
        verificationLogRepository.save(log);

        return toResponse(bookingRepository.findById(bookingId).orElseThrow());
    }

    public static BookingDtos.BookingResponse toResponse(BookingRecord b) {
        return new BookingDtos.BookingResponse(
                b.id(),
                b.bookingCode(),
                b.resourceId(),
                b.resourceCode(),
                b.resourceType(),
                b.venueId(),
                b.venueName(),
                b.vehicleNumber(),
                b.startTime(),
                b.endTime(),
                b.amount(),
                b.status().name(),
                b.qrSignature(),
                b.createdAt()
        );
    }

    private void validateTimeRange(OffsetDateTime start, OffsetDateTime end) {
        if (start == null || end == null || !end.isAfter(start)) {
            throw new BadRequestException("endTime must be strictly after startTime.");
        }
    }

    private BigDecimal calculatePrice(
            BigDecimal baseHourlyRate,
            ResourceType resourceType,
            OffsetDateTime start,
            OffsetDateTime end
    ) {
        long minutes = Math.max(60, Duration.between(start, end).toMinutes());
        BigDecimal hours = BigDecimal.valueOf(minutes).divide(BigDecimal.valueOf(60), 2, RoundingMode.CEILING);
        BigDecimal multiplier = switch (resourceType) {
            case EV_CHARGER -> BigDecimal.valueOf(1.5);
            case DESK -> BigDecimal.valueOf(1.2);
            case PARKING -> BigDecimal.ONE;
        };
        return baseHourlyRate.multiply(hours).multiply(multiplier).setScale(2, RoundingMode.HALF_UP);
    }

    private String generateBookingCode(String prefix) {
        StringBuilder sb = new StringBuilder(prefix).append("-");
        for (int i = 0; i < 6; i++) {
            sb.append(CODE_CHARS.charAt(RANDOM.nextInt(CODE_CHARS.length())));
        }
        return sb.toString();
    }
}
