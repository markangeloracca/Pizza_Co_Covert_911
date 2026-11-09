package com.pizzaco.responder.repository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.responder.model.ArchiveModels.ActivityLogEntry;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

/**
 * Persists every responder activity log entry, and the investigation archive compiled from them
 * once a dispatch reaches RESOLVED.
 */
@Repository
public class ResponderActivityLogRepository {

    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public ResponderActivityLogRepository(NamedParameterJdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    public void insert(ActivityLogEntry entry) {
        String sql = """
            INSERT INTO responder_activity_log (
                log_id, responder_id, incident_id, event_type, status, reason, lat, lng, occurred_at, archived
            )
            VALUES (
                :logId, :responderId, :incidentId, :eventType, :status, :reason, :lat, :lng, :occurredAt, FALSE
            )
            """;
        jdbc.update(sql, new MapSqlParameterSource()
            .addValue("logId", entry.logId())
            .addValue("responderId", entry.responderId())
            .addValue("incidentId", entry.incidentId())
            .addValue("eventType", entry.eventType())
            .addValue("status", entry.status())
            .addValue("reason", entry.reason())
            .addValue("lat", entry.lat())
            .addValue("lng", entry.lng())
            .addValue("occurredAt", toTimestamp(entry.occurredAt())));
    }

    /** Marks every log entry for this incident as archived and (re)writes its investigation summary row. */
    @Transactional
    public void archiveIncident(ArchivedIncidentSummary summary) {
        jdbc.update(
            "UPDATE responder_activity_log SET archived = TRUE WHERE incident_id = :incidentId",
            new MapSqlParameterSource().addValue("incidentId", summary.incidentId())
        );
        String sql = """
            INSERT INTO responder_incident_archive (
                incident_id, responder_id, order_id, priority_level, incident_category, suspect_status,
                subject, dispatched_at, resolved_at, archived_at, log_entry_count
            )
            VALUES (
                :incidentId, :responderId, :orderId, :priorityLevel, :incidentCategory, :suspectStatus,
                CAST(:subject AS jsonb), :dispatchedAt, :resolvedAt, :archivedAt, :logEntryCount
            )
            ON CONFLICT (incident_id) DO UPDATE SET
                responder_id = EXCLUDED.responder_id,
                order_id = EXCLUDED.order_id,
                priority_level = EXCLUDED.priority_level,
                incident_category = EXCLUDED.incident_category,
                suspect_status = EXCLUDED.suspect_status,
                subject = EXCLUDED.subject,
                dispatched_at = EXCLUDED.dispatched_at,
                resolved_at = EXCLUDED.resolved_at,
                archived_at = EXCLUDED.archived_at,
                log_entry_count = EXCLUDED.log_entry_count
            """;
        jdbc.update(sql, new MapSqlParameterSource()
            .addValue("incidentId", summary.incidentId())
            .addValue("responderId", summary.responderId())
            .addValue("orderId", summary.orderId())
            .addValue("priorityLevel", summary.priorityLevel())
            .addValue("incidentCategory", summary.incidentCategory())
            .addValue("suspectStatus", summary.suspectStatus())
            .addValue("subject", toJson(summary.subject()))
            .addValue("dispatchedAt", toTimestamp(summary.dispatchedAt()))
            .addValue("resolvedAt", toTimestamp(summary.resolvedAt()))
            .addValue("archivedAt", toTimestamp(summary.archivedAt()))
            .addValue("logEntryCount", summary.logEntryCount()));
    }

    public int countEntriesForIncident(String incidentId) {
        Integer count = jdbc.queryForObject(
            "SELECT COUNT(*) FROM responder_activity_log WHERE incident_id = :incidentId",
            new MapSqlParameterSource().addValue("incidentId", incidentId),
            Integer.class
        );
        return count != null ? count : 0;
    }

    public List<ArchivedIncidentSummary> findArchiveSummaries() {
        return jdbc.getJdbcTemplate().query(
            "SELECT * FROM responder_incident_archive ORDER BY archived_at DESC",
            this::mapSummary
        );
    }

    public Optional<ArchivedIncidentSummary> findArchiveSummaryById(String incidentId) {
        List<ArchivedIncidentSummary> results = jdbc.query(
            "SELECT * FROM responder_incident_archive WHERE incident_id = :incidentId",
            new MapSqlParameterSource().addValue("incidentId", incidentId),
            this::mapSummary
        );
        return results.stream().findFirst();
    }

    public List<ActivityLogEntry> findLogEntriesForIncident(String incidentId) {
        String sql = """
            SELECT * FROM responder_activity_log
            WHERE incident_id = :incidentId
            ORDER BY occurred_at ASC
            """;
        return jdbc.query(
            sql,
            new MapSqlParameterSource().addValue("incidentId", incidentId),
            this::mapEntry
        );
    }

    /** The start of this responder's current (not yet archived) shift: their latest LOGIN after their last archived shift's logout. */
    public Optional<Instant> findOpenShiftLoginAt(String responderId) {
        String sql = """
            SELECT MAX(occurred_at) AS login_at
            FROM responder_activity_log
            WHERE responder_id = :responderId
              AND event_type = 'LOGIN'
              AND occurred_at > COALESCE(
                  (SELECT MAX(logout_at) FROM responder_shift_archive WHERE responder_id = :responderId),
                  '-infinity'::timestamptz
              )
            """;
        Timestamp loginAt = jdbc.queryForObject(
            sql, new MapSqlParameterSource().addValue("responderId", responderId), Timestamp.class
        );
        return Optional.ofNullable(loginAt).map(Timestamp::toInstant);
    }

    public List<ActivityLogEntry> findLogEntriesBetween(String responderId, Instant from, Instant to) {
        String sql = """
            SELECT * FROM responder_activity_log
            WHERE responder_id = :responderId
              AND occurred_at >= :from
              AND occurred_at <= :to
            ORDER BY occurred_at ASC
            """;
        return jdbc.query(
            sql,
            new MapSqlParameterSource()
                .addValue("responderId", responderId)
                .addValue("from", toTimestamp(from))
                .addValue("to", toTimestamp(to)),
            this::mapEntry
        );
    }

    public void insertShiftArchive(ArchivedShiftSummary summary) {
        String sql = """
            INSERT INTO responder_shift_archive (
                shift_id, responder_id, responder_name, responder_callsign,
                login_at, logout_at, archived_at, log_entry_count
            )
            VALUES (
                :shiftId, :responderId, :responderName, :responderCallsign,
                :loginAt, :logoutAt, :archivedAt, :logEntryCount
            )
            """;
        jdbc.update(sql, new MapSqlParameterSource()
            .addValue("shiftId", summary.shiftId())
            .addValue("responderId", summary.responderId())
            .addValue("responderName", summary.responderName())
            .addValue("responderCallsign", summary.responderCallsign())
            .addValue("loginAt", toTimestamp(summary.loginAt()))
            .addValue("logoutAt", toTimestamp(summary.logoutAt()))
            .addValue("archivedAt", toTimestamp(summary.archivedAt()))
            .addValue("logEntryCount", summary.logEntryCount()));
    }

    public List<ArchivedShiftSummary> findShiftSummaries() {
        return jdbc.getJdbcTemplate().query(
            "SELECT * FROM responder_shift_archive ORDER BY archived_at DESC",
            this::mapShiftSummary
        );
    }

    public Optional<ArchivedShiftSummary> findShiftSummaryById(String shiftId) {
        List<ArchivedShiftSummary> results = jdbc.query(
            "SELECT * FROM responder_shift_archive WHERE shift_id = :shiftId",
            new MapSqlParameterSource().addValue("shiftId", shiftId),
            this::mapShiftSummary
        );
        return results.stream().findFirst();
    }

    private ArchivedShiftSummary mapShiftSummary(ResultSet rs, int rowNum) throws SQLException {
        return new ArchivedShiftSummary(
            rs.getString("shift_id"),
            rs.getString("responder_id"),
            rs.getString("responder_name"),
            rs.getString("responder_callsign"),
            readInstant(rs, "login_at"),
            readInstant(rs, "logout_at"),
            readInstant(rs, "archived_at"),
            rs.getInt("log_entry_count")
        );
    }

    private ArchivedIncidentSummary mapSummary(ResultSet rs, int rowNum) throws SQLException {
        return new ArchivedIncidentSummary(
            rs.getString("incident_id"),
            rs.getString("responder_id"),
            rs.getString("order_id"),
            rs.getString("priority_level"),
            rs.getString("incident_category"),
            rs.getString("suspect_status"),
            fromJson(rs.getString("subject"), new TypeReference<Map<String, Object>>() {}),
            readInstant(rs, "dispatched_at"),
            readInstant(rs, "resolved_at"),
            readInstant(rs, "archived_at"),
            rs.getInt("log_entry_count")
        );
    }

    private ActivityLogEntry mapEntry(ResultSet rs, int rowNum) throws SQLException {
        return new ActivityLogEntry(
            rs.getString("log_id"),
            rs.getString("responder_id"),
            rs.getString("incident_id"),
            rs.getString("event_type"),
            rs.getString("status"),
            rs.getString("reason"),
            (Double) rs.getObject("lat"),
            (Double) rs.getObject("lng"),
            readInstant(rs, "occurred_at")
        );
    }

    private String toJson(Object value) {
        if (value == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to serialize archive JSON", e);
        }
    }

    private <T> T fromJson(String json, TypeReference<T> typeReference) {
        if (json == null) {
            return null;
        }
        try {
            return objectMapper.readValue(json, typeReference);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Failed to deserialize archive JSON", e);
        }
    }

    private Timestamp toTimestamp(Instant instant) {
        return instant != null ? Timestamp.from(instant) : null;
    }

    private Instant readInstant(ResultSet rs, String column) throws SQLException {
        Timestamp timestamp = rs.getTimestamp(column);
        return timestamp != null ? timestamp.toInstant() : null;
    }
}
