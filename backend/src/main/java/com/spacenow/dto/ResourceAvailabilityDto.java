package com.spacenow.dto;

import com.spacenow.domain.ResourceStatus;
import com.spacenow.domain.ResourceType;

import java.util.Map;
import java.util.UUID;

public record ResourceAvailabilityDto(
        UUID id,
        UUID venueId,
        String code,
        ResourceType resourceType,
        Map<String, Object> metadata,
        ResourceStatus status,
        boolean availableForWindow
) {}
