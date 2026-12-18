package com.spacenow.controller;

import com.spacenow.domain.ResourceType;
import com.spacenow.dto.ResourceAvailabilityDto;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.service.VenueService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/venues")
public class VenueController {

    private final VenueService venueService;

    public VenueController(VenueService venueService) {
        this.venueService = venueService;
    }

    @GetMapping("/nearby")
    public ResponseEntity<List<VenueSummaryDto>> findNearby(
            @RequestParam(required = false) Double lat,
            @RequestParam(required = false) Double lng,
            @RequestParam(defaultValue = "25") double radiusKm,
            @RequestParam(required = false) ResourceType type
    ) {
        return ResponseEntity.ok(venueService.findNearby(lat, lng, radiusKm, type));
    }

    @GetMapping("/{venueId}")
    public ResponseEntity<VenueSummaryDto> getVenue(@PathVariable UUID venueId) {
        return ResponseEntity.ok(venueService.getVenue(venueId));
    }

    @GetMapping("/{venueId}/resources")
    public ResponseEntity<List<ResourceAvailabilityDto>> getResources(
            @PathVariable UUID venueId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime start,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) OffsetDateTime end,
            @RequestParam(required = false) ResourceType type
    ) {
        return ResponseEntity.ok(venueService.getResourcesForWindow(venueId, start, end, type));
    }
}
