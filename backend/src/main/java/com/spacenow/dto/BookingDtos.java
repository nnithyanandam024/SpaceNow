package com.spacenow.dto;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record BookingDtos() {
    public record HoldRequest(
            @NotNull UUID resourceId,
            @NotNull OffsetDateTime startTime,
            @NotNull OffsetDateTime endTime
    ) {}

    public record HoldResponse(
            String holdToken,
            UUID resourceId,
            OffsetDateTime startTime,
            OffsetDateTime endTime,
            long expiresInSeconds
    ) {}

    public record ConfirmBookingRequest(
            @NotNull UUID resourceId,
            @NotNull OffsetDateTime startTime,
            @NotNull OffsetDateTime endTime,
            String holdToken,
            String vehicleNumber,
            String paymentMethod
    ) {}

    public record BookingResponse(
            UUID id,
            String bookingCode,
            UUID resourceId,
            String resourceCode,
            String resourceType,
            UUID venueId,
            String venueName,
            String vehicleNumber,
            OffsetDateTime startTime,
            OffsetDateTime endTime,
            BigDecimal amount,
            String status,
            String qrSignature,
            OffsetDateTime createdAt
    ) {}
}
