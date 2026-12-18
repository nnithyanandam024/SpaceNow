package com.spacenow.service;

import java.math.BigDecimal;
import java.time.OffsetDateTime;
import java.util.UUID;

public record BookingConfirmedEvent(
        UUID bookingId,
        String bookingCode,
        UUID userId,
        UUID resourceId,
        BigDecimal amount,
        OffsetDateTime startTime,
        OffsetDateTime endTime
) {
}
