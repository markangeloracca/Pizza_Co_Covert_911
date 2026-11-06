package com.pizzaco.livelocation.repository;

import com.pizzaco.livelocation.model.LiveLocationModels.CallerLocationUpdatedEvent;
import com.pizzaco.livelocation.model.LiveLocationModels.CoordinatesPayload;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class CallerLocationRepository {

    private final NamedParameterJdbcTemplate jdbc;

    public CallerLocationRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public void saveLocationUpdate(CallerLocationUpdatedEvent event) {
        CoordinatesPayload coords = event.coordinates();
        Instant capturedAt = coords.capturedAt() != null ? coords.capturedAt() : event.occurredAt();

        String upsertLatestSql = """
            INSERT INTO caller_latest_locations (
                user_id,
                order_id,
                lat,
                lng,
                accuracy_meters,
                heading_degrees,
                speed_mps,
                captured_at,
                updated_at
            )
            VALUES (
                :userId,
                :orderId,
                :lat,
                :lng,
                :accuracyMeters,
                :headingDegrees,
                :speedMps,
                :capturedAt,
                :updatedAt
            )
            ON CONFLICT (user_id)
            DO UPDATE SET
                order_id = EXCLUDED.order_id,
                lat = EXCLUDED.lat,
                lng = EXCLUDED.lng,
                accuracy_meters = EXCLUDED.accuracy_meters,
                heading_degrees = EXCLUDED.heading_degrees,
                speed_mps = EXCLUDED.speed_mps,
                captured_at = EXCLUDED.captured_at,
                updated_at = EXCLUDED.updated_at
            """;

        MapSqlParameterSource params = new MapSqlParameterSource()
            .addValue("eventId", event.eventId())
            .addValue("userId", event.userId())
            .addValue("orderId", event.orderId())
            .addValue("lat", coords.lat())
            .addValue("lng", coords.lng())
            .addValue("accuracyMeters", coords.accuracyMeters())
            .addValue("headingDegrees", coords.headingDegrees())
            .addValue("speedMps", coords.speedMetersPerSecond())
            .addValue("capturedAt", Timestamp.from(capturedAt))
            .addValue("updatedAt", Timestamp.from(event.occurredAt()));

        jdbc.update(upsertLatestSql, params);

        String insertHistorySql = """
            INSERT INTO caller_location_history (
                event_id,
                user_id,
                order_id,
                lat,
                lng,
                accuracy_meters,
                heading_degrees,
                speed_mps,
                captured_at,
                recorded_at
            )
            VALUES (
                :eventId,
                :userId,
                :orderId,
                :lat,
                :lng,
                :accuracyMeters,
                :headingDegrees,
                :speedMps,
                :capturedAt,
                :updatedAt
            )
            ON CONFLICT (event_id) DO NOTHING
            """;

        jdbc.update(insertHistorySql, params);
    }

    public Optional<CallerLocationUpdatedEvent> findLatestByOrderId(String userId, String orderId) {
        String sql = """
            SELECT *
            FROM caller_latest_locations
            WHERE user_id = :userId
              AND (:orderId IS NULL OR order_id = :orderId)
            """;
        MapSqlParameterSource params = new MapSqlParameterSource()
            .addValue("userId", userId)
            .addValue("orderId", orderId);
        List<CallerLocationUpdatedEvent> results = jdbc.query(sql, params, this::mapLatestRow);
        return results.stream().findFirst();
    }

    private CallerLocationUpdatedEvent mapLatestRow(ResultSet rs, int rowNum) throws SQLException {
        Instant capturedAt = readInstant(rs, "captured_at");
        Instant updatedAt = readInstant(rs, "updated_at");
        Double accuracy = rs.getObject("accuracy_meters", Double.class);
        Double heading = rs.getObject("heading_degrees", Double.class);
        Double speed = rs.getObject("speed_mps", Double.class);

        return new CallerLocationUpdatedEvent(
            "latest-" + rs.getString("user_id"),
            "callers.location-updated",
            updatedAt,
            rs.getString("user_id"),
            rs.getString("order_id"),
            new CoordinatesPayload(
                rs.getDouble("lat"),
                rs.getDouble("lng"),
                accuracy,
                heading,
                speed,
                capturedAt
            )
        );
    }

    private Instant readInstant(ResultSet rs, String col) throws SQLException {
        Timestamp ts = rs.getTimestamp(col);
        return ts != null ? ts.toInstant() : null;
    }
}
