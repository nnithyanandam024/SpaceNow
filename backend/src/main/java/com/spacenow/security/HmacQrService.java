package com.spacenow.security;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.UUID;

@Service
public class HmacQrService {

    private static final String HMAC_ALG = "HmacSHA256";
    private final SecretKeySpec keySpec;

    public HmacQrService(@Value("${spacenow.qr.hmac-secret}") String secret) {
        this.keySpec = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), HMAC_ALG);
    }

    public String sign(String bookingCode, UUID resourceId, OffsetDateTime startTime, OffsetDateTime endTime) {
        String payload = buildPayload(bookingCode, resourceId, startTime, endTime);
        try {
            Mac mac = Mac.getInstance(HMAC_ALG);
            mac.init(keySpec);
            byte[] raw = mac.doFinal(payload.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(raw);
        } catch (Exception e) {
            throw new IllegalStateException("Failed to sign QR payload", e);
        }
    }

    public boolean verify(
            String bookingCode,
            UUID resourceId,
            OffsetDateTime startTime,
            OffsetDateTime endTime,
            String providedSignature
    ) {
        if (providedSignature == null || providedSignature.isBlank()) {
            return false;
        }
        String expected = sign(bookingCode, resourceId, startTime, endTime);
        return MessageDigest.isEqual(
                expected.getBytes(StandardCharsets.UTF_8),
                providedSignature.trim().toLowerCase().getBytes(StandardCharsets.UTF_8)
        );
    }

    private String buildPayload(String bookingCode, UUID resourceId, OffsetDateTime startTime, OffsetDateTime endTime) {
        return bookingCode + "|" + resourceId + "|" + startTime.toInstant().getEpochSecond() + "|" + endTime.toInstant().getEpochSecond();
    }
}
