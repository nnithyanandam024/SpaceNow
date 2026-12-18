package com.spacenow.controller;

import com.spacenow.dto.BookingDtos;
import com.spacenow.dto.StaffAdminDtos;
import com.spacenow.security.UserPrincipal;
import com.spacenow.service.StaffService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/staff")
public class StaffController {

    private final StaffService staffService;

    public StaffController(StaffService staffService) {
        this.staffService = staffService;
    }

    @PostMapping("/verify-qr")
    public ResponseEntity<StaffAdminDtos.VerifyQrResponse> verifyQr(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody StaffAdminDtos.VerifyQrRequest request
    ) {
        return ResponseEntity.ok(staffService.verifyQr(principal.userId(), request));
    }

    @PostMapping("/manual-booking")
    public ResponseEntity<BookingDtos.BookingResponse> createManualBooking(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody StaffAdminDtos.ManualBookingRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(staffService.createManualBooking(principal.userId(), request));
    }

    @GetMapping("/bookings")
    public ResponseEntity<List<BookingDtos.BookingResponse>> listBookings() {
        return ResponseEntity.ok(staffService.listRecentBookings());
    }

    @PostMapping("/bookings/{bookingId}/check-in")
    public ResponseEntity<BookingDtos.BookingResponse> checkIn(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID bookingId
    ) {
        return ResponseEntity.ok(staffService.checkInBooking(principal.userId(), bookingId));
    }

    @PostMapping("/bookings/{bookingId}/check-out")
    public ResponseEntity<BookingDtos.BookingResponse> checkOut(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID bookingId
    ) {
        return ResponseEntity.ok(staffService.checkOutBooking(principal.userId(), bookingId));
    }
}
