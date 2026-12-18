package com.spacenow.service;

import com.spacenow.domain.*;
import com.spacenow.dto.AuthDtos;
import com.spacenow.dto.StaffAdminDtos;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.exception.ApiExceptions.ConflictException;
import com.spacenow.exception.ApiExceptions.NotFoundException;
import com.spacenow.repository.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

@Service
public class AdminService {

    private final VenueRepository venueRepository;
    private final ResourceRepository resourceRepository;
    private final BookingRepository bookingRepository;
    private final PaymentRepository paymentRepository;
    private final UserRepository userRepository;
    private final VerificationLogRepository verificationLogRepository;
    private final PasswordEncoder passwordEncoder;

    public AdminService(
            VenueRepository venueRepository,
            ResourceRepository resourceRepository,
            BookingRepository bookingRepository,
            PaymentRepository paymentRepository,
            UserRepository userRepository,
            VerificationLogRepository verificationLogRepository,
            PasswordEncoder passwordEncoder
    ) {
        this.venueRepository = venueRepository;
        this.resourceRepository = resourceRepository;
        this.bookingRepository = bookingRepository;
        this.paymentRepository = paymentRepository;
        this.userRepository = userRepository;
        this.verificationLogRepository = verificationLogRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional(readOnly = true)
    public StaffAdminDtos.DashboardSummaryResponse getDashboardSummary() {
        List<ResourceEntity> resources = resourceRepository.findAll();
        long available = resources.stream().filter(r -> r.getStatus() == ResourceStatus.AVAILABLE).count();
        long occupied = resources.stream().filter(r -> r.getStatus() == ResourceStatus.OCCUPIED || r.getStatus() == ResourceStatus.HELD).count();
        BigDecimal revenue = paymentRepository.sumSuccessfulRevenue();

        return new StaffAdminDtos.DashboardSummaryResponse(
                venueRepository.countVenues(),
                resources.size(),
                available,
                occupied,
                bookingRepository.countAllBookings(),
                revenue != null ? revenue : BigDecimal.ZERO
        );
    }

    @Transactional
    public VenueSummaryDto createVenue(StaffAdminDtos.CreateVenueRequest request) {
        return venueRepository.createVenue(
                request.name().trim(),
                request.address(),
                request.city(),
                request.latitude(),
                request.longitude(),
                request.baseHourlyRate()
        );
    }

    @Transactional
    public ResourceEntity createResource(StaffAdminDtos.CreateResourceRequest request) {
        if (venueRepository.findVenueById(request.venueId()).isEmpty()) {
            throw new NotFoundException("Venue not found: " + request.venueId());
        }
        ResourceEntity entity = new ResourceEntity();
        entity.setVenueId(request.venueId());
        entity.setCode(request.code().trim().toUpperCase());
        entity.setResourceType(request.resourceType());
        entity.setMetadata(request.metadata());
        entity.setStatus(ResourceStatus.AVAILABLE);
        return resourceRepository.save(entity);
    }

    @Transactional
    public AuthDtos.UserInfo createStaff(StaffAdminDtos.CreateStaffRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCase(normalizedEmail)) {
            throw new ConflictException("Email already registered.");
        }
        UserEntity staff = new UserEntity();
        staff.setFullName(request.fullName().trim());
        staff.setEmail(normalizedEmail);
        staff.setPhone(request.phone());
        staff.setPasswordHash(passwordEncoder.encode(request.password()));
        staff.setRole(Role.STAFF);
        staff.setStatus("ACTIVE");
        UserEntity saved = userRepository.save(staff);

        return new AuthDtos.UserInfo(
                saved.getId().toString(),
                saved.getFullName(),
                saved.getEmail(),
                saved.getPhone(),
                saved.getRole().name()
        );
    }

    @Transactional(readOnly = true)
    public List<AuthDtos.UserInfo> listStaff() {
        return userRepository.findByRoleOrderByCreatedAtDesc(Role.STAFF).stream()
                .map(u -> new AuthDtos.UserInfo(
                        u.getId().toString(),
                        u.getFullName(),
                        u.getEmail(),
                        u.getPhone(),
                        u.getRole().name()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<VerificationLogEntity> getRecentAuditLogs() {
        return verificationLogRepository.findTop50ByOrderByCreatedAtDesc();
    }

    @Transactional
    public ResourceEntity updateResourceStatus(UUID resourceId, ResourceStatus status) {
        ResourceEntity entity = resourceRepository.findById(resourceId)
                .orElseThrow(() -> new NotFoundException("Resource not found: " + resourceId));
        entity.setStatus(status);
        return resourceRepository.save(entity);
    }

    @Transactional
    public void deleteResource(UUID resourceId) {
        if (!resourceRepository.existsById(resourceId)) {
            throw new NotFoundException("Resource not found: " + resourceId);
        }
        resourceRepository.deleteById(resourceId);
    }
}
