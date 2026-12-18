package com.spacenow.service;

import com.spacenow.exception.ApiExceptions.ConflictException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

@Service
public class HoldService {

    private static final String HOLD_KEY_PREFIX = "spacenow:holds:";

    // Atomic Lua script: purges expired holds in the resource's hash, checks for overlap, and inserts new hold.
    private static final DefaultRedisScript<Long> ACQUIRE_HOLD_SCRIPT = new DefaultRedisScript<>("""
            local key = KEYS[1]
            local nowEpoch = tonumber(ARGV[1])
            local reqStart = tonumber(ARGV[2])
            local reqEnd = tonumber(ARGV[3])
            local token = ARGV[4]
            local userId = ARGV[5]
            local ttl = tonumber(ARGV[6])
            local expiresAt = nowEpoch + ttl

            local entries = redis.call('HGETALL', key)
            for i = 1, #entries, 2 do
                local field = entries[i]
                local val = entries[i + 1]
                local u, s, e, exp = string.match(val, '([^|]+)|([^|]+)|([^|]+)|([^|]+)')
                if exp and tonumber(exp) <= nowEpoch then
                    redis.call('HDEL', key, field)
                elseif s and e then
                    local exStart = tonumber(s)
                    local exEnd = tonumber(e)
                    if exStart < reqEnd and exEnd > reqStart then
                        return 0
                    end
                end
            end

            local payload = userId .. '|' .. reqStart .. '|' .. reqEnd .. '|' .. expiresAt
            redis.call('HSET', key, token, payload)
            redis.call('EXPIRE', key, ttl + 60)
            return 1
            """, Long.class);

    private static final DefaultRedisScript<Long> VERIFY_AND_CONSUME_SCRIPT = new DefaultRedisScript<>("""
            local key = KEYS[1]
            local token = ARGV[1]
            local userId = ARGV[2]
            local reqStart = tonumber(ARGV[3])
            local reqEnd = tonumber(ARGV[4])
            local nowEpoch = tonumber(ARGV[5])

            local val = redis.call('HGET', key, token)
            if not val then
                return 0
            end
            local u, s, e, exp = string.match(val, '([^|]+)|([^|]+)|([^|]+)|([^|]+)')
            if not exp or tonumber(exp) <= nowEpoch then
                redis.call('HDEL', key, token)
                return 0
            end
            if u ~= userId or tonumber(s) ~= reqStart or tonumber(e) ~= reqEnd then
                return -1
            end
            redis.call('HDEL', key, token)
            return 1
            """, Long.class);

    private final StringRedisTemplate redisTemplate;
    private final long holdTtlSeconds;

    public HoldService(
            StringRedisTemplate redisTemplate,
            @Value("${spacenow.hold.ttl-seconds:600}") long holdTtlSeconds
    ) {
        this.redisTemplate = redisTemplate;
        this.holdTtlSeconds = holdTtlSeconds;
    }

    public String acquireHold(UUID resourceId, UUID userId, OffsetDateTime startTime, OffsetDateTime endTime) {
        String key = HOLD_KEY_PREFIX + resourceId;
        String holdToken = UUID.randomUUID().toString();
        long nowEpoch = Instant.now().getEpochSecond();

        Long result = redisTemplate.execute(
                ACQUIRE_HOLD_SCRIPT,
                List.of(key),
                String.valueOf(nowEpoch),
                String.valueOf(startTime.toInstant().getEpochSecond()),
                String.valueOf(endTime.toInstant().getEpochSecond()),
                holdToken,
                userId.toString(),
                String.valueOf(holdTtlSeconds)
        );

        if (result == null || result == 0L) {
            throw new ConflictException("Resource is temporarily held by another user for this time window.");
        }
        return holdToken;
    }

    public void validateAndConsumeHold(
            UUID resourceId,
            UUID userId,
            String holdToken,
            OffsetDateTime startTime,
            OffsetDateTime endTime
    ) {
        String key = HOLD_KEY_PREFIX + resourceId;
        long nowEpoch = Instant.now().getEpochSecond();

        Long result = redisTemplate.execute(
                VERIFY_AND_CONSUME_SCRIPT,
                List.of(key),
                holdToken,
                userId.toString(),
                String.valueOf(startTime.toInstant().getEpochSecond()),
                String.valueOf(endTime.toInstant().getEpochSecond()),
                String.valueOf(nowEpoch)
        );

        if (result == null || result == 0L) {
            throw new ConflictException("Hold has expired or does not exist. Please re-select your slot.");
        }
        if (result == -1L) {
            throw new ConflictException("Hold token does not match the current user or time range.");
        }
    }

    public long getHoldTtlSeconds() {
        return holdTtlSeconds;
    }
}
