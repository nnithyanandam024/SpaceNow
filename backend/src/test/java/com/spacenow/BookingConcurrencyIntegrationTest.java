package com.spacenow;

import com.spacenow.domain.ResourceType;
import com.spacenow.dto.AuthDtos;
import com.spacenow.dto.BookingDtos;
import com.spacenow.dto.StaffAdminDtos;
import com.spacenow.dto.VenueSummaryDto;
import com.spacenow.exception.ApiExceptions.ConflictException;
import com.spacenow.service.AuthService;
import com.spacenow.service.BookingService;
import com.spacenow.service.StaffService;
import com.spacenow.service.VenueService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
class BookingConcurrencyIntegrationTest {

    @Autowired
    private BookingService bookingService;

    @Autowired
    private VenueService venueService;

    @Autowired
    private AuthService authService;

    @Autowired
    private StaffService staffService;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @BeforeEach
    @AfterEach
    void cleanupTestRecords() {
        jdbcTemplate.update("""
                DELETE FROM verification_logs
                WHERE booking_id IN (
                    SELECT b.id FROM bookings b
                    JOIN users u ON u.id = b.user_id
                    WHERE u.email LIKE '%@test.com'
                )
                """);
        jdbcTemplate.update("""
                DELETE FROM bookings
                WHERE user_id IN (SELECT id FROM users WHERE email LIKE '%@test.com')
                """);
        jdbcTemplate.update("DELETE FROM users WHERE email LIKE '%@test.com'");
        jdbcTemplate.update("UPDATE resources SET status = 'AVAILABLE' WHERE status <> 'MAINTENANCE'");
    }

    @Test
    void postgisNearbySearchFiltersByMultiAssetResourceType() {
        List<VenueSummaryDto> allVenues = venueService.findNearby(11.4967, 77.2764, 15.0, null);
        assertFalse(allVenues.isEmpty());
        assertEquals("BIT College Campus Hub", allVenues.get(0).name());

        List<VenueSummaryDto> evVenues = venueService.findNearby(11.4967, 77.2764, 15.0, ResourceType.EV_CHARGER);
        assertFalse(evVenues.isEmpty());
        assertEquals("BIT College Campus Hub", evVenues.get(0).name());

        List<VenueSummaryDto> deskVenues = venueService.findNearby(11.4967, 77.2764, 15.0, ResourceType.DESK);
        assertEquals(1, deskVenues.size());
        assertEquals("BIT College Campus Hub", deskVenues.get(0).name());
    }

    @Test
    void concurrentConfirmBookingAllowsExactlyOneWinnerAndPreventsOverlap() throws Exception {
        UUID resourceId = UUID.fromString("22222222-2222-2222-2222-222222222101"); // A-101
        OffsetDateTime start = OffsetDateTime.now(ZoneOffset.UTC).plusDays(5).withMinute(0).withSecond(0).withNano(0);
        OffsetDateTime end = start.plusHours(2);

        List<UUID> userIds = new ArrayList<>();
        for (int i = 0; i < 4; i++) {
            String email = "concurrent-" + UUID.randomUUID() + "@test.com";
            AuthDtos.AuthResponse reg = authService.register(
                    new AuthDtos.RegisterRequest("User " + i, email, null, "pass1234")
            );
            userIds.add(UUID.fromString(reg.user().id()));
        }

        ExecutorService pool = Executors.newFixedThreadPool(4);
        CountDownLatch ready = new CountDownLatch(4);
        CountDownLatch go = new CountDownLatch(1);
        AtomicInteger successes = new AtomicInteger(0);
        AtomicInteger conflicts = new AtomicInteger(0);
        List<Future<?>> futures = new ArrayList<>();

        for (UUID uid : userIds) {
            futures.add(pool.submit(() -> {
                ready.countDown();
                go.await(5, TimeUnit.SECONDS);
                try {
                    bookingService.confirmBooking(
                            uid,
                            "idem-" + uid,
                            new BookingDtos.ConfirmBookingRequest(resourceId, start, end, null, "TN-38-XX-1111", "UPI")
                    );
                    successes.incrementAndGet();
                } catch (ConflictException ex) {
                    conflicts.incrementAndGet();
                }
                return null;
            }));
        }

        ready.await(5, TimeUnit.SECONDS);
        go.countDown();
        for (Future<?> f : futures) {
            f.get(15, TimeUnit.SECONDS);
        }
        pool.shutdown();

        assertEquals(1, successes.get(), "Exactly one concurrent booking must succeed");
        assertEquals(3, conflicts.get(), "All competing overlapping bookings must fail with ConflictException");
    }

    @Test
    void holdIdempotencyAndHmacQrVerificationWorkEndToEnd() {
        UUID evResourceId = UUID.fromString("22222222-2222-2222-2222-222222222104"); // EV-01
        OffsetDateTime start = OffsetDateTime.now(ZoneOffset.UTC).plusMinutes(10);
        OffsetDateTime end = start.plusHours(2);

        AuthDtos.AuthResponse u1 = authService.register(
                new AuthDtos.RegisterRequest("EV User 1", "ev1-" + UUID.randomUUID() + "@test.com", null, "pass1234")
        );
        AuthDtos.AuthResponse u2 = authService.register(
                new AuthDtos.RegisterRequest("EV User 2", "ev2-" + UUID.randomUUID() + "@test.com", null, "pass1234")
        );
        UUID userId1 = UUID.fromString(u1.user().id());
        UUID userId2 = UUID.fromString(u2.user().id());

        // 1. Redis hold blocks second overlapping user
        BookingDtos.HoldResponse hold = bookingService.holdResource(
                userId1,
                new BookingDtos.HoldRequest(evResourceId, start, end)
        );
        assertThrows(ConflictException.class, () -> bookingService.holdResource(
                userId2,
                new BookingDtos.HoldRequest(evResourceId, start.plusMinutes(30), end.plusMinutes(30))
        ));

        // 2. Confirm with idempotency key + replay returns same booking
        String idemKey = "idem-" + UUID.randomUUID();
        BookingDtos.ConfirmBookingRequest confirmReq = new BookingDtos.ConfirmBookingRequest(
                evResourceId, start, end, hold.holdToken(), "TN-38-EV-2026", "UPI"
        );
        BookingDtos.BookingResponse first = bookingService.confirmBooking(userId1, idemKey, confirmReq);
        BookingDtos.BookingResponse replay = bookingService.confirmBooking(userId1, idemKey, confirmReq);
        assertEquals(first.id(), replay.id());
        assertEquals(first.bookingCode(), replay.bookingCode());

        // 3. Tampered QR signature rejected, valid HMAC signature accepted
        UUID staffId = userId2; // passed explicitly to service
        StaffAdminDtos.VerifyQrResponse tampered = staffService.verifyQr(
                staffId,
                new StaffAdminDtos.VerifyQrRequest(first.bookingCode(), "tampered-sig")
        );
        assertFalse(tampered.valid());

        StaffAdminDtos.VerifyQrResponse valid = staffService.verifyQr(
                staffId,
                new StaffAdminDtos.VerifyQrRequest(first.bookingCode(), first.qrSignature())
        );
        assertTrue(valid.valid());
        assertEquals("ENTRY_SCAN", valid.action());
        assertEquals("CHECKED_IN", valid.booking().status());
    }
}
