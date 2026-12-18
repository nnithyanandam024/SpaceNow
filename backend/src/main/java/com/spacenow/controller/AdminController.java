package com.spacenow.controller;

import com.spacenow.domain.ResourceEntity;
import com.spacenow.domain.ResourceStatus;
import com.spacenow.domain.VerificationLogEntity;
import com.spacenow.dto.AuthDtos;
import com.spacenow.dto.StaffAdminDtos;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.service.AdminService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;

    public AdminController(AdminService adminService) {
        this.adminService = adminService;
    }

    @GetMapping("/dashboard")
    public ResponseEntity<StaffAdminDtos.DashboardSummaryResponse> getDashboard() {
        return ResponseEntity.ok(adminService.getDashboardSummary());
    }

    @PostMapping("/venues")
    public ResponseEntity<VenueSummaryDto> createVenue(@Valid @RequestBody StaffAdminDtos.CreateVenueRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createVenue(request));
    }

    @PostMapping("/resources")
    public ResponseEntity<ResourceEntity> createResource(@Valid @RequestBody StaffAdminDtos.CreateResourceRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createResource(request));
    }

    @PostMapping("/staff")
    public ResponseEntity<AuthDtos.UserInfo> createStaff(@Valid @RequestBody StaffAdminDtos.CreateStaffRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(adminService.createStaff(request));
    }

    @GetMapping("/staff")
    public ResponseEntity<List<AuthDtos.UserInfo>> listStaff() {
        return ResponseEntity.ok(adminService.listStaff());
    }

    @GetMapping("/logs")
    public ResponseEntity<List<VerificationLogEntity>> getAuditLogs() {
        return ResponseEntity.ok(adminService.getRecentAuditLogs());
    }

    @PatchMapping("/resources/{resourceId}/status")
    public ResponseEntity<ResourceEntity> updateResourceStatus(
            @PathVariable UUID resourceId,
            @RequestBody Map<String, String> body
    ) {
        ResourceStatus status = ResourceStatus.valueOf(body.getOrDefault("status", "AVAILABLE").toUpperCase());
        return ResponseEntity.ok(adminService.updateResourceStatus(resourceId, status));
    }

    @DeleteMapping("/resources/{resourceId}")
    public ResponseEntity<Void> deleteResource(@PathVariable UUID resourceId) {
        adminService.deleteResource(resourceId);
        return ResponseEntity.noContent().build();
    }
}
