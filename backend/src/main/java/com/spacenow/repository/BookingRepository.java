package com.spacenow.repository;

import com.spacenow.domain.BookingRecord;
import com.spacenow.domain.BookingStatus;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Repository
public class BookingRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public BookingRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<BookingRecord> findByIdempotencyKey(String idempotencyKey) {
        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            return Optional.empty();
        }
        String sql = baseSelect() + " WHERE b.idempotency_key = :key";
        List<BookingRecord> list = jdbc.query(sql, new MapSqlParameterSource("key", idempotencyKey), this::mapBooking);
        return list.stream().findFirst();
    }

    public Optional<BookingRecord> findById(UUID bookingId) {
        String sql = baseSelect() + " WHERE b.id = :id";
        List<BookingRecord> list = jdbc.query(sql, new MapSqlParameterSource("id", bookingId), this::mapBooking);
        return list.stream().findFirst();
    }

    public Optional<BookingRecord> findByCodeOrVehicle(String query) {
        String sql = baseSelect() + """
             WHERE UPPER(b.booking_code) = UPPER(:exact)
                OR UPPER(COALESCE(b.vehicle_number, '')) = UPPER(:exact)
             ORDER BY b.created_at DESC
             LIMIT 1
            """;
        List<BookingRecord> list = jdbc.query(sql, new MapSqlParameterSource("exact", query.trim()), this::mapBooking);
        return list.stream().findFirst();
    }

    public List<BookingRecord> findByUserId(UUID userId) {
        String sql = baseSelect() + " WHERE b.user_id = :userId ORDER BY b.created_at DESC";
        return jdbc.query(sql, new MapSqlParameterSource("userId", userId), this::mapBooking);
    }

    public List<BookingRecord> findRecentBookings(int limit) {
        String sql = baseSelect() + " ORDER BY b.created_at DESC LIMIT :limit";
        return jdbc.query(sql, new MapSqlParameterSource("limit", limit), this::mapBooking);
    }

    public Set<UUID> findBusyResourceIds(UUID venueId, OffsetDateTime startTime, OffsetDateTime endTime) {
        String sql = """
            SELECT b.resource_id
            FROM bookings b
            JOIN resources r ON r.id = b.resource_id
            WHERE r.venue_id = :venueId
              AND b.status IN ('HELD', 'CONFIRMED', 'CHECKED_IN')
              AND b.time_range && tstzrange(:startTime, :endTime, '[)')
            """;
        var params = new MapSqlParameterSource()
                .addValue("venueId", venueId)
                .addValue("startTime", startTime)
                .addValue("endTime", endTime);
        return Set.copyOf(jdbc.query(sql, params, (rs, rowNum) -> rs.getObject("resource_id", UUID.class)));
    }

    public boolean hasActiveOverlap(UUID resourceId, OffsetDateTime startTime, OffsetDateTime endTime) {
        String sql = """
            SELECT EXISTS (
                SELECT 1
                FROM bookings
                WHERE resource_id = :resourceId
                  AND status IN ('HELD', 'CONFIRMED', 'CHECKED_IN')
                  AND time_range && tstzrange(:startTime, :endTime, '[)')
            )
            """;
        var params = new MapSqlParameterSource()
                .addValue("resourceId", resourceId)
                .addValue("startTime", startTime)
                .addValue("endTime", endTime);
        Boolean exists = jdbc.queryForObject(sql, params, Boolean.class);
        return Boolean.TRUE.equals(exists);
    }

    public BookingRecord insertBooking(
            String bookingCode,
            UUID userId,
            UUID resourceId,
            String vehicleNumber,
            String bookingType,
            String idempotencyKey,
            OffsetDateTime startTime,
            OffsetDateTime endTime,
            BigDecimal amount,
            BookingStatus status,
            String qrSignature,
            OffsetDateTime actualCheckIn
    ) {
        String sql = """
            INSERT INTO bookings (
                booking_code, user_id, resource_id, vehicle_number, booking_type,
                idempotency_key, time_range, amount, status, qr_signature, actual_check_in
            )
            VALUES (
                :bookingCode, :userId, :resourceId, :vehicleNumber, :bookingType,
                :idempotencyKey, tstzrange(:startTime, :endTime, '[)'), :amount, :status, :qrSignature, :actualCheckIn
            )
            RETURNING id
            """;
        var params = new MapSqlParameterSource()
                .addValue("bookingCode", bookingCode)
                .addValue("userId", userId)
                .addValue("resourceId", resourceId)
                .addValue("vehicleNumber", vehicleNumber)
                .addValue("bookingType", bookingType)
                .addValue("idempotencyKey", idempotencyKey)
                .addValue("startTime", startTime)
                .addValue("endTime", endTime)
                .addValue("amount", amount)
                .addValue("status", status.name())
                .addValue("qrSignature", qrSignature)
                .addValue("actualCheckIn", actualCheckIn);

        UUID id = jdbc.queryForObject(sql, params, UUID.class);
        return findById(id).orElseThrow();
    }

    public void updateStatus(UUID bookingId, BookingStatus status, OffsetDateTime checkIn, OffsetDateTime checkOut) {
        String sql = """
            UPDATE bookings
            SET status = :status,
                actual_check_in = COALESCE(:checkIn, actual_check_in),
                actual_check_out = COALESCE(:checkOut, actual_check_out)
            WHERE id = :id
            """;
        jdbc.update(sql, new MapSqlParameterSource()
                .addValue("id", bookingId)
                .addValue("status", status.name())
                .addValue("checkIn", checkIn)
                .addValue("checkOut", checkOut));
    }

    public long countAllBookings() {
        Long count = jdbc.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM bookings", Long.class);
        return count != null ? count : 0L;
    }

    private String baseSelect() {
        return """
            SELECT
                b.id,
                b.booking_code,
                b.user_id,
                b.resource_id,
                r.code AS resource_code,
                r.resource_type,
                v.id AS venue_id,
                v.name AS venue_name,
                b.vehicle_number,
                b.booking_type,
                b.idempotency_key,
                lower(b.time_range) AS start_time,
                upper(b.time_range) AS end_time,
                b.amount,
                b.status,
                b.qr_signature,
                b.actual_check_in,
                b.actual_check_out,
                b.created_at
            FROM bookings b
            JOIN resources r ON r.id = b.resource_id
            JOIN venues v ON v.id = r.venue_id
            """;
    }

    private BookingRecord mapBooking(ResultSet rs, int rowNum) throws SQLException {
        return new BookingRecord(
                rs.getObject("id", UUID.class),
                rs.getString("booking_code"),
                rs.getObject("user_id", UUID.class),
                rs.getObject("resource_id", UUID.class),
                rs.getString("resource_code"),
                rs.getString("resource_type"),
                rs.getObject("venue_id", UUID.class),
                rs.getString("venue_name"),
                rs.getString("vehicle_number"),
                rs.getString("booking_type"),
                rs.getString("idempotency_key"),
                rs.getObject("start_time", OffsetDateTime.class),
                rs.getObject("end_time", OffsetDateTime.class),
                rs.getBigDecimal("amount"),
                BookingStatus.valueOf(rs.getString("status")),
                rs.getString("qr_signature"),
                rs.getObject("actual_check_in", OffsetDateTime.class),
                rs.getObject("actual_check_out", OffsetDateTime.class),
                rs.getObject("created_at", OffsetDateTime.class)
        );
    }
}
