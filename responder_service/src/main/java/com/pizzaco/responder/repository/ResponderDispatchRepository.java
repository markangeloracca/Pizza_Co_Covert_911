package com.pizzaco.responder.repository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.StatusChange;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;
@Repository
public class ResponderDispatchRepository {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    public ResponderDispatchRepository(
        NamedParameterJdbcTemplate jdbc,
        ObjectMapper objectMapper
    ) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }
    @Transactional
    public void save(ResponderDispatchView dispatch) {
        String sql = """
            INSERT INTO responder_dispatches (
                responder_id,
                incident_id,
                event_id,
                event_type,
                occurred_at,
                order_id,
                priority_level,
                incident_category,
                suspect_status,
                tactical_flags,
                location,
                subject,
                status,
                received_at,
                updated_at
            )
            VALUES (
                :responderId,
                :incidentId,
                :eventId,
                :eventType,
                :occurredAt,
                :orderId,
                :priorityLevel,
                :incidentCategory,
                :suspectStatus,
                CAST(:tacticalFlags AS jsonb),
                CAST(:location AS jsonb),
                CAST(:subject AS jsonb),
                :status,
                :receivedAt,
                :updatedAt
            )
            ON CONFLICT (responder_id, incident_id)
            DO UPDATE SET
                event_id = EXCLUDED.event_id,
                event_type = EXCLUDED.event_type,
                occurred_at = EXCLUDED.occurred_at,
                order_id = EXCLUDED.order_id,
                priority_level = EXCLUDED.priority_level,
                incident_category = EXCLUDED.incident_category,
                suspect_status = EXCLUDED.suspect_status,
                tactical_flags = EXCLUDED.tactical_flags,
                location = EXCLUDED.location,
                subject = EXCLUDED.subject,
                status = EXCLUDED.status,
                received_at = EXCLUDED.received_at,
                updated_at = EXCLUDED.updated_at
            """;
        MapSqlParameterSource params =
            new MapSqlParameterSource()
                .addValue("responderId", dispatch.responderId())
                .addValue("incidentId", dispatch.incidentId())
                .addValue("eventId", dispatch.eventId())
                .addValue("eventType", dispatch.eventType())
                .addValue(
                    "occurredAt",
                    toTimestamp(dispatch.occurredAt())
                )
                .addValue("orderId", dispatch.orderId())
                .addValue("priorityLevel", dispatch.priorityLevel())
                .addValue("incidentCategory", dispatch.incidentCategory())
                .addValue("suspectStatus", dispatch.suspectStatus())
                .addValue(
                    "tacticalFlags",
                    toJson(
                        dispatch.tacticalFlags() != null
                            ? dispatch.tacticalFlags()
                            : List.of()
                    )
                )
                .addValue("location", toJson(dispatch.location()))
                .addValue("subject", toJson(dispatch.subject()))
                .addValue("status", dispatch.status())
                .addValue(
                    "receivedAt",
                    toTimestamp(dispatch.receivedAt())
                )
                .addValue(
                    "updatedAt",
                    toTimestamp(dispatch.updatedAt())
                );
        jdbc.update(sql, params);
        String deleteHistory = """
            DELETE FROM dispatch_status_history
            WHERE responder_id = :responderId
              AND incident_id = :incidentId
            """;
        jdbc.update(deleteHistory, params);
        String insertHistory = """
            INSERT INTO dispatch_status_history (
                responder_id,
                incident_id,
                sequence_number,
                status,
                changed_at
            )
            VALUES (
                :responderId,
                :incidentId,
                :sequenceNumber,
                :status,
                :changedAt
            )
            """;
        List<StatusChange> history = dispatch.statusHistory();
        if (history != null) {
            for (int i = 0; i < history.size(); i++) {
                StatusChange change = history.get(i);
                MapSqlParameterSource historyParams =
                    new MapSqlParameterSource()
                        .addValue(
                            "responderId",
                            dispatch.responderId()
                        )
                        .addValue(
                            "incidentId",
                            dispatch.incidentId()
                        )
                        .addValue("sequenceNumber", i)
                        .addValue("status", change.status())
                        .addValue(
                            "changedAt",
                            toTimestamp(change.at())
                        );
                jdbc.update(insertHistory, historyParams);
            }
        }
    }
    public List<ResponderDispatchView> findAll() {
        String sql = """
            SELECT *
            FROM responder_dispatches
            ORDER BY received_at DESC
            """;
        return jdbc.getJdbcTemplate().query(
            sql,
            this::mapDispatch
        );
    }
    private ResponderDispatchView mapDispatch(
        ResultSet rs,
        int rowNum
    ) throws SQLException {
        String responderId = rs.getString("responder_id");
        String incidentId = rs.getString("incident_id");
        List<String> flags = fromJson(
            rs.getString("tactical_flags"),
            new TypeReference<List<String>>() {}
        );
        Map<String, Object> location = fromJson(
            rs.getString("location"),
            new TypeReference<Map<String, Object>>() {}
        );
        Map<String, Object> subject = fromJson(
            rs.getString("subject"),
            new TypeReference<Map<String, Object>>() {}
        );
        List<StatusChange> history =
            findHistory(responderId, incidentId);
        return new ResponderDispatchView(
            rs.getString("event_id"),
            rs.getString("event_type"),
            readInstant(rs, "occurred_at"),
            incidentId,
            rs.getString("order_id"),
            responderId,
            rs.getString("priority_level"),
            rs.getString("incident_category"),
            rs.getString("suspect_status"),
            flags != null ? flags : List.of(),
            location,
            subject,
            rs.getString("status"),
            history,
            readInstant(rs, "received_at"),
            readInstant(rs, "updated_at")
        );
    }
    private List<StatusChange> findHistory(
        String responderId,
        String incidentId
    ) {
        String sql = """
            SELECT status, changed_at
            FROM dispatch_status_history
            WHERE responder_id = :responderId
              AND incident_id = :incidentId
            ORDER BY sequence_number
            """;
        MapSqlParameterSource params =
            new MapSqlParameterSource()
                .addValue("responderId", responderId)
                .addValue("incidentId", incidentId);
        return jdbc.query(
            sql,
            params,
            (rs, rowNum) -> new StatusChange(
                rs.getString("status"),
                readInstant(rs, "changed_at")
            )
        );
    }
    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(
                "Failed to serialize responder dispatch JSON",
                e
            );
        }
    }
    private <T> T fromJson(
        String json,
        TypeReference<T> typeReference
    ) {
        if (json == null) {
            return null;
        }
        try {
            return objectMapper.readValue(json, typeReference);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(
                "Failed to deserialize responder dispatch JSON",
                e
            );
        }
    }
    private Timestamp toTimestamp(Instant instant) {
        return instant != null
            ? Timestamp.from(instant)
            : null;
    }
    private Instant readInstant(
        ResultSet rs,
        String column
    ) throws SQLException {
        Timestamp timestamp = rs.getTimestamp(column);
        return timestamp != null
            ? timestamp.toInstant()
            : null;
    }
}