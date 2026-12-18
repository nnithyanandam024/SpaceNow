package com.spacenow.service;

import com.spacenow.domain.ResourceEntity;
import com.spacenow.domain.ResourceStatus;
import com.spacenow.domain.ResourceType;
import com.spacenow.dto.ResourceAvailabilityDto;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.exception.ApiExceptions.BadRequestException;
import com.spacenow.exception.ApiExceptions.NotFoundException;
import com.spacenow.repository.BookingRepository;
import com.spacenow.repository.ResourceRepository;
import com.spacenow.repository.VenueRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class VenueService {

    private final VenueRepository venueRepository;
    private final ResourceRepository resourceRepository;
    private final BookingRepository bookingRepository;

    public VenueService(
            VenueRepository venueRepository,
            ResourceRepository resourceRepository,
            BookingRepository bookingRepository
    ) {
        this.venueRepository = venueRepository;
        this.resourceRepository = resourceRepository;
        this.bookingRepository = bookingRepository;
    }

    @Transactional(readOnly = true)
    public List<VenueSummaryDto> findNearby(Double lat, Double lng, double radiusKm, ResourceType type) {
        String typeStr = type != null ? type.name() : null;
        if (lat == null || lng == null) {
            return venueRepository.findAllVenues();
        }
        if (radiusKm <= 0 || radiusKm > 500) {
            throw new BadRequestException("radiusKm must be between 0 and 500.");
        }
        return venueRepository.findNearbyVenues(lat, lng, radiusKm, typeStr);
    }

    @Transactional(readOnly = true)
    public VenueSummaryDto getVenue(UUID venueId) {
        return venueRepository.findVenueById(venueId)
                .orElseThrow(() -> new NotFoundException("Venue not found: " + venueId));
    }

    @Transactional(readOnly = true)
    public List<ResourceAvailabilityDto> getResourcesForWindow(
            UUID venueId,
            OffsetDateTime startTime,
            OffsetDateTime endTime,
            ResourceType type
    ) {
        if (venueRepository.findVenueById(venueId).isEmpty()) {
            throw new NotFoundException("Venue not found: " + venueId);
        }

        OffsetDateTime effectiveStart = startTime != null ? startTime : OffsetDateTime.now();
        OffsetDateTime effectiveEnd = endTime != null ? endTime : effectiveStart.plusHours(2);
        if (!effectiveEnd.isAfter(effectiveStart)) {
            throw new BadRequestException("endTime must be after startTime.");
        }

        List<ResourceEntity> resources = type != null
                ? resourceRepository.findByVenueIdAndResourceTypeOrderByCodeAsc(venueId, type)
                : resourceRepository.findByVenueIdOrderByCodeAsc(venueId);

        Set<UUID> busyResourceIds = bookingRepository.findBusyResourceIds(venueId, effectiveStart, effectiveEnd);

        return resources.stream()
                .map(r -> {
                    boolean isMaint = r.getStatus() == ResourceStatus.MAINTENANCE;
                    boolean hasOverlap = busyResourceIds.contains(r.getId());
                    boolean available = !isMaint && !hasOverlap;
                    return new ResourceAvailabilityDto(
                            r.getId(),
                            r.getVenueId(),
                            r.getCode(),
                            r.getResourceType(),
                            r.getMetadata(),
                            isMaint ? ResourceStatus.MAINTENANCE : (hasOverlap ? ResourceStatus.OCCUPIED : ResourceStatus.AVAILABLE),
                            available
                    );
                })
                .toList();
    }
}
