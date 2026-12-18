package com.spacenow.dto;

import com.spacenow.domain.ResourceType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.Map;
import java.util.UUID;

public record StaffAdminDtos() {
    public record VerifyQrRequest(
            @NotBlank String bookingCode,
            String qrSignature
    ) {}

    public record VerifyQrResponse(
            boolean valid,
            String action,
            String message,
            BookingDtos.BookingResponse booking
    ) {}

    public record ManualBookingRequest(
            @NotNull UUID resourceId,
            @NotBlank String vehicleNumber,
            String paymentMethod,
            Integer durationHours
    ) {}

    public record CreateVenueRequest(
            @NotBlank String name,
            String address,
            String city,
            double latitude,
            double longitude,
            BigDecimal baseHourlyRate
    ) {}

    public record CreateResourceRequest(
            @NotNull UUID venueId,
            @NotBlank String code,
            @NotNull ResourceType resourceType,
            Map<String, Object> metadata
    ) {}

    public record CreateStaffRequest(
            @NotBlank String fullName,
            @NotBlank String email,
            String phone,
            @NotBlank String password
    ) {}

    public record DashboardSummaryResponse(
            long totalVenues,
            long totalResources,
            long availableResources,
            long occupiedResources,
            long totalBookings,
            BigDecimal totalRevenue
    ) {}
}
