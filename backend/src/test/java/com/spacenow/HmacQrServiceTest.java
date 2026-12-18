package com.spacenow;

import com.spacenow.security.HmacQrService;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

class HmacQrServiceTest {

    private final HmacQrService qrService = new HmacQrService("test-secret-hmac-key-32-characters");

    @Test
    void signsAndVerifiesPayloadAndRejectsTampering() {
        UUID resourceId = UUID.randomUUID();
        OffsetDateTime start = OffsetDateTime.of(2026, 12, 20, 10, 0, 0, 0, ZoneOffset.UTC);
        OffsetDateTime end = start.plusHours(2);

        String sig = qrService.sign("SN-ABC123", resourceId, start, end);

        assertTrue(qrService.verify("SN-ABC123", resourceId, start, end, sig));
        assertFalse(qrService.verify("SN-TAMPER", resourceId, start, end, sig));
        assertFalse(qrService.verify("SN-ABC123", resourceId, start, end.plusHours(1), sig));
        assertFalse(qrService.verify("SN-ABC123", resourceId, start, end, "0000deadbeef"));
        assertFalse(qrService.verify("SN-ABC123", resourceId, start, end, null));
    }
}
