package com.pizzaco.commandcenter.repository;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.ResponderState;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
@Repository
public class ResponderRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public ResponderRepository(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }
    public void save(ResponderUnit responder) {
        String sql = """
            INSERT INTO responders (
                responder_id,
                callsign,
                state,
                lat,
                lng,
                assigned_incident_id,
                updated_at,
                last_seen_at,
                unavailable_reason,
                unavailable_until
            )
            VALUES (
                :responderId,
                :callsign,
                :state,
                :lat,
                :lng,
                :assignedIncidentId,
                :updatedAt,
                :lastSeenAt,
                :unavailableReason,
                :unavailableUntil
            )
            ON CONFLICT (responder_id)
            DO UPDATE SET
                callsign = EXCLUDED.callsign,
                state = EXCLUDED.state,
                lat = EXCLUDED.lat,
                lng = EXCLUDED.lng,
                assigned_incident_id = EXCLUDED.assigned_incident_id,
                updated_at = EXCLUDED.updated_at,
                last_seen_at = EXCLUDED.last_seen_at,
                unavailable_reason = EXCLUDED.unavailable_reason,
                unavailable_until = EXCLUDED.unavailable_until
            """;
        MapSqlParameterSource params = new MapSqlParameterSource()
            .addValue("responderId", responder.responderId())
            .addValue("callsign", responder.callsign())
            .addValue("state", responder.state().name())
            .addValue("lat", responder.lat())
            .addValue("lng", responder.lng())
            .addValue(
                "assignedIncidentId",
                responder.assignedIncidentId()
            )
            .addValue(
                "updatedAt",
                Timestamp.from(responder.updatedAt())
            )
            .addValue("lastSeenAt", toTimestamp(responder.lastSeenAt()))
            .addValue("unavailableReason", responder.unavailableReason())
            .addValue("unavailableUntil", toTimestamp(responder.unavailableUntil()));
        jdbc.update(sql, params);
    }
    public Optional<ResponderUnit> findById(String responderId) {
        String sql = """
            SELECT *
            FROM responders
            WHERE responder_id = :responderId
            """;
        MapSqlParameterSource params =
            new MapSqlParameterSource("responderId", responderId);
        List<ResponderUnit> results =
            jdbc.query(sql, params, this::mapResponder);
        return results.stream().findFirst();
    }
    public List<ResponderUnit> findAll() {
        String sql = """
            SELECT *
            FROM responders
            ORDER BY responder_id
            """;
        return jdbc.getJdbcTemplate().query(
            sql,
            this::mapResponder
        );
    }
    private ResponderUnit mapResponder(
        ResultSet rs,
        int rowNum
    ) throws SQLException {
        Timestamp updatedTimestamp =
            rs.getTimestamp("updated_at");
        return new ResponderUnit(
            rs.getString("responder_id"),
            rs.getString("callsign"),
            ResponderState.valueOf(rs.getString("state")),
            readNullableDouble(rs, "lat"),
            readNullableDouble(rs, "lng"),
            rs.getString("assigned_incident_id"),
            updatedTimestamp.toInstant(),
            toInstant(rs.getTimestamp("last_seen_at")),
            rs.getString("unavailable_reason"),
            toInstant(rs.getTimestamp("unavailable_until"))
        );
    }
    private static Timestamp toTimestamp(java.time.Instant instant) {
        return instant != null ? Timestamp.from(instant) : null;
    }
    private static java.time.Instant toInstant(Timestamp timestamp) {
        return timestamp != null ? timestamp.toInstant() : null;
    }
    private Double readNullableDouble(
        ResultSet rs,
        String column
    ) throws SQLException {
        double value = rs.getDouble(column);
        return rs.wasNull() ? null : value;
    }
}