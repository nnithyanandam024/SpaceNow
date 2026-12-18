package com.spacenow.domain;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record BookingRecord(
        UUID id,
        String bookingCode,
        UUID userId,
        UUID resourceId,
        String resourceCode,
        String resourceType,
        UUID venueId,
        String venueName,
        String vehicleNumber,
        String bookingType,
        String idempotencyKey,
        OffsetDateTime startTime,
        OffsetDateTime endTime,
        BigDecimal amount,
        BookingStatus status,
        String qrSignature,
        OffsetDateTime actualCheckIn,
        OffsetDateTime actualCheckOut,
        OffsetDateTime createdAt
) {}
