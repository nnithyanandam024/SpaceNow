package com.spacenow.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record VenueSummaryDto(
        UUID id,
        String name,
        String address,
        String city,
        double latitude,
        double longitude,
        BigDecimal baseHourlyRate,
        double distanceKm,
        long totalResources,
        long availableResources
) {}
