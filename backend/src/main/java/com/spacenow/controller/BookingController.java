package com.spacenow.controller;

import com.spacenow.dto.BookingDtos;
import com.spacenow.security.UserPrincipal;
import com.spacenow.service.BookingService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/bookings")
public class BookingController {

    private final BookingService bookingService;

    public BookingController(BookingService bookingService) {
        this.bookingService = bookingService;
    }

    @PostMapping("/hold")
    public ResponseEntity<BookingDtos.HoldResponse> holdResource(
            @AuthenticationPrincipal UserPrincipal principal,
            @Valid @RequestBody BookingDtos.HoldRequest request
    ) {
        return ResponseEntity.ok(bookingService.holdResource(principal.userId(), request));
    }

    @PostMapping("/confirm")
    public ResponseEntity<BookingDtos.BookingResponse> confirmBooking(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestHeader(value = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody BookingDtos.ConfirmBookingRequest request
    ) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(bookingService.confirmBooking(principal.userId(), idempotencyKey, request));
    }

    @GetMapping("/me")
    public ResponseEntity<List<BookingDtos.BookingResponse>> myBookings(
            @AuthenticationPrincipal UserPrincipal principal
    ) {
        return ResponseEntity.ok(bookingService.getUserBookings(principal.userId()));
    }

    @PostMapping("/{bookingId}/cancel")
    public ResponseEntity<BookingDtos.BookingResponse> cancelBooking(
            @AuthenticationPrincipal UserPrincipal principal,
            @PathVariable UUID bookingId
    ) {
        return ResponseEntity.ok(bookingService.cancelBooking(principal.userId(), principal.role(), bookingId));
    }
}
