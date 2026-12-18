package com.spacenow.repository;

import com.spacenow.dto.VenueSummaryDto;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class VenueRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public VenueRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<VenueSummaryDto> findNearbyVenues(double lat, double lng, double radiusKm, String resourceType) {
        double radiusMeters = radiusKm * 1000.0;
        boolean hasTypeFilter = resourceType != null && !resourceType.isBlank();

        String sql = hasTypeFilter ? """
            SELECT
                v.id,
                v.name,
                v.address,
                v.city,
                ST_Y(v.location::geometry) AS lat,
                ST_X(v.location::geometry) AS lng,
                v.base_hourly_rate,
                ROUND((ST_Distance(v.location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km,
                COUNT(r.id) FILTER (WHERE r.resource_type = :resourceType) AS total_resources,
                COUNT(r.id) FILTER (WHERE r.status = 'AVAILABLE' AND r.resource_type = :resourceType) AS available_resources
            FROM venues v
            LEFT JOIN resources r ON r.venue_id = v.id
            WHERE ST_DWithin(v.location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radiusMeters)
            GROUP BY v.id
            HAVING COUNT(r.id) FILTER (WHERE r.resource_type = :resourceType) > 0
            ORDER BY distance_km ASC
            """ : """
            SELECT
                v.id,
                v.name,
                v.address,
                v.city,
                ST_Y(v.location::geometry) AS lat,
                ST_X(v.location::geometry) AS lng,
                v.base_hourly_rate,
                ROUND((ST_Distance(v.location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric, 2) AS distance_km,
                COUNT(r.id) AS total_resources,
                COUNT(r.id) FILTER (WHERE r.status = 'AVAILABLE') AS available_resources
            FROM venues v
            LEFT JOIN resources r ON r.venue_id = v.id
            WHERE ST_DWithin(v.location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :radiusMeters)
            GROUP BY v.id
            ORDER BY distance_km ASC
            """;

        var params = new MapSqlParameterSource()
                .addValue("lat", lat)
                .addValue("lng", lng)
                .addValue("radiusMeters", radiusMeters)
                .addValue("resourceType", resourceType, java.sql.Types.VARCHAR);

        return jdbc.query(sql, params, (rs, rowNum) -> mapVenue(rs));
    }

    public List<VenueSummaryDto> findAllVenues() {
        String sql = """
            SELECT
                v.id,
                v.name,
                v.address,
                v.city,
                ST_Y(v.location::geometry) AS lat,
                ST_X(v.location::geometry) AS lng,
                v.base_hourly_rate,
                0.0 AS distance_km,
                COUNT(r.id) AS total_resources,
                COUNT(r.id) FILTER (WHERE r.status = 'AVAILABLE') AS available_resources
            FROM venues v
            LEFT JOIN resources r ON r.venue_id = v.id
            GROUP BY v.id
            ORDER BY v.name ASC
            """;
        return jdbc.query(sql, (rs, rowNum) -> mapVenue(rs));
    }

    public Optional<VenueSummaryDto> findVenueById(UUID venueId) {
        String sql = """
            SELECT
                v.id,
                v.name,
                v.address,
                v.city,
                ST_Y(v.location::geometry) AS lat,
                ST_X(v.location::geometry) AS lng,
                v.base_hourly_rate,
                0.0 AS distance_km,
                COUNT(r.id) AS total_resources,
                COUNT(r.id) FILTER (WHERE r.status = 'AVAILABLE') AS available_resources
            FROM venues v
            LEFT JOIN resources r ON r.venue_id = v.id
            WHERE v.id = :venueId
            GROUP BY v.id
            """;
        List<VenueSummaryDto> rows = jdbc.query(sql, new MapSqlParameterSource("venueId", venueId), (rs, rowNum) -> mapVenue(rs));
        return rows.stream().findFirst();
    }

    public VenueSummaryDto createVenue(String name, String address, String city, double lat, double lng, BigDecimal baseHourlyRate) {
        String sql = """
            INSERT INTO venues (name, address, city, location, base_hourly_rate)
            VALUES (:name, :address, :city, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography, :rate)
            RETURNING id
            """;
        UUID id = jdbc.queryForObject(sql, new MapSqlParameterSource()
                .addValue("name", name)
                .addValue("address", address)
                .addValue("city", city != null && !city.isBlank() ? city : "Sathyamangalam")
                .addValue("lat", lat)
                .addValue("lng", lng)
                .addValue("rate", baseHourlyRate != null ? baseHourlyRate : BigDecimal.valueOf(30)), UUID.class);

        return findVenueById(id).orElseThrow();
    }

    public long countVenues() {
        Long count = jdbc.getJdbcTemplate().queryForObject("SELECT COUNT(*) FROM venues", Long.class);
        return count != null ? count : 0L;
    }

    private VenueSummaryDto mapVenue(ResultSet rs) throws SQLException {
        return new VenueSummaryDto(
                rs.getObject("id", UUID.class),
                rs.getString("name"),
                rs.getString("address"),
                rs.getString("city"),
                rs.getDouble("lat"),
                rs.getDouble("lng"),
                rs.getBigDecimal("base_hourly_rate"),
                rs.getDouble("distance_km"),
                rs.getLong("total_resources"),
                rs.getLong("available_resources")
        );
    }
}
