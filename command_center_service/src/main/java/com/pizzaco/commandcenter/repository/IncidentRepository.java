package com.pizzaco.commandcenter.repository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.LocationBreadcrumb;
import com.pizzaco.commandcenter.model.IncidentCategory;
import com.pizzaco.commandcenter.model.IncidentState;
import com.pizzaco.commandcenter.model.IncidentStatus;
import com.pizzaco.commandcenter.model.PriorityLevel;
import com.pizzaco.commandcenter.model.SuspectStatus;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
@Repository
public class IncidentRepository {
    private final NamedParameterJdbcTemplate jdbc;
    private final ObjectMapper objectMapper;
    public IncidentRepository(
        NamedParameterJdbcTemplate jdbc,
        ObjectMapper objectMapper
    ) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }
    public void save(Incident incident) {
        String sql = """
            INSERT INTO incidents (
                incident_id,
                source_order_id,
                victim_id,
                victim_name,
                victim_phone,
                home_address,
                emergency_contact,
                incident_category,
                priority_level,
                suspect_status,
                tactical_flags,
                unrecognized,
                coordinates,
                full_address,
                covert_notes_history,
                latest_report_status,
                state,
                needs_operator_review,
                assigned_responder_id,
                declined_responder_ids,
                created_at,
                updated_at,
                dispatched_at,
                accepted_at,
                en_route_at,
                on_scene_at,
                resolved_at,
                location_history
            )
            VALUES (
                :incidentId,
                :sourceOrderId,
                :victimId,
                :victimName,
                :victimPhone,
                :homeAddress,
                CAST(:emergencyContact AS jsonb),
                :incidentCategory,
                :priorityLevel,
                :suspectStatus,
                CAST(:tacticalFlags AS jsonb),
                CAST(:unrecognized AS jsonb),
                CAST(:coordinates AS jsonb),
                :fullAddress,
                CAST(:covertNotesHistory AS jsonb),
                :latestReportStatus,
                :state,
                :needsOperatorReview,
                :assignedResponderId,
                CAST(:declinedResponderIds AS jsonb),
                :createdAt,
                :updatedAt,
                :dispatchedAt,
                :acceptedAt,
                :enRouteAt,
                :onSceneAt,
                :resolvedAt,
                CAST(:locationHistory AS jsonb)
            )
            ON CONFLICT (incident_id)
            DO UPDATE SET
                source_order_id = EXCLUDED.source_order_id,
                victim_id = EXCLUDED.victim_id,
                victim_name = EXCLUDED.victim_name,
                victim_phone = EXCLUDED.victim_phone,
                home_address = EXCLUDED.home_address,
                emergency_contact = EXCLUDED.emergency_contact,
                incident_category = EXCLUDED.incident_category,
                priority_level = EXCLUDED.priority_level,
                suspect_status = EXCLUDED.suspect_status,
                tactical_flags = EXCLUDED.tactical_flags,
                unrecognized = EXCLUDED.unrecognized,
                coordinates = EXCLUDED.coordinates,
                full_address = EXCLUDED.full_address,
                covert_notes_history = EXCLUDED.covert_notes_history,
                latest_report_status = EXCLUDED.latest_report_status,
                state = EXCLUDED.state,
                needs_operator_review = EXCLUDED.needs_operator_review,
                assigned_responder_id = EXCLUDED.assigned_responder_id,
                declined_responder_ids = EXCLUDED.declined_responder_ids,
                updated_at = EXCLUDED.updated_at,
                dispatched_at = EXCLUDED.dispatched_at,
                accepted_at = EXCLUDED.accepted_at,
                en_route_at = EXCLUDED.en_route_at,
                on_scene_at = EXCLUDED.on_scene_at,
                resolved_at = EXCLUDED.resolved_at,
                location_history = EXCLUDED.location_history
            """;
        MapSqlParameterSource params = new MapSqlParameterSource()
            .addValue("incidentId", incident.incidentId())
            .addValue("sourceOrderId", incident.sourceOrderId())
            .addValue("victimId", incident.victimId())
            .addValue("victimName", incident.victimName())
            .addValue("victimPhone", incident.victimPhone())
            .addValue("homeAddress", incident.homeAddress())
            .addValue("emergencyContact", toJson(incident.emergencyContact()))
            .addValue("incidentCategory", incident.incidentCategory().name())
            .addValue("priorityLevel", incident.priorityLevel().name())
            .addValue("suspectStatus", incident.suspectStatus().name())
            .addValue("tacticalFlags", toJson(
                incident.tacticalFlags() != null
                    ? incident.tacticalFlags()
                    : List.of()
            ))
            .addValue("unrecognized", toJson(
                incident.unrecognized() != null
                    ? incident.unrecognized()
                    : List.of()
            ))
            .addValue("coordinates", toJson(incident.coordinates()))
            .addValue("fullAddress", incident.fullAddress())
            .addValue("covertNotesHistory", toJson(
                incident.covertNotesHistory() != null
                    ? incident.covertNotesHistory()
                    : List.of()
            ))
            .addValue("latestReportStatus", incident.latestReportStatus().name())
            .addValue("state", incident.state().name())
            .addValue("needsOperatorReview", incident.needsOperatorReview())
            .addValue("assignedResponderId", incident.assignedResponderId())
            .addValue("declinedResponderIds", toJson(
                incident.declinedResponderIds() != null
                    ? incident.declinedResponderIds()
                    : Set.of()
            ))
            .addValue("createdAt", toTimestamp(incident.createdAt()))
            .addValue("updatedAt", toTimestamp(incident.updatedAt()))
            .addValue("dispatchedAt", toTimestamp(incident.dispatchedAt()))
            .addValue("acceptedAt", toTimestamp(incident.acceptedAt()))
            .addValue("enRouteAt", toTimestamp(incident.enRouteAt()))
            .addValue("onSceneAt", toTimestamp(incident.onSceneAt()))
            .addValue("resolvedAt", toTimestamp(incident.resolvedAt()))
            .addValue("locationHistory", toJson(
                incident.locationHistory() != null
                    ? incident.locationHistory()
                    : List.of()
            ));
        jdbc.update(sql, params);
    }
    public Optional<Incident> findById(String incidentId) {
        String sql = """
            SELECT *
            FROM incidents
            WHERE incident_id = :incidentId
            """;
        MapSqlParameterSource params =
            new MapSqlParameterSource("incidentId", incidentId);
        List<Incident> results =
            jdbc.query(sql, params, this::mapIncident);
        return results.stream().findFirst();
    }
    public List<Incident> findAll() {
        String sql = """
            SELECT *
            FROM incidents
            ORDER BY created_at DESC
            """;
        return jdbc.getJdbcTemplate().query(sql, this::mapIncident);
    }
    private Incident mapIncident(ResultSet rs, int rowNum)
        throws SQLException {
        EmergencyContact emergencyContact = fromJson(
            rs.getString("emergency_contact"),
            new TypeReference<EmergencyContact>() {}
        );
        Coordinates coordinates = fromJson(
            rs.getString("coordinates"),
            new TypeReference<Coordinates>() {}
        );
        List<String> tacticalFlags = fromJson(
            rs.getString("tactical_flags"),
            new TypeReference<List<String>>() {}
        );
        List<String> unrecognized = fromJson(
            rs.getString("unrecognized"),
            new TypeReference<List<String>>() {}
        );
        List<String> covertNotesHistory = fromJson(
            rs.getString("covert_notes_history"),
            new TypeReference<List<String>>() {}
        );
        Set<String> declinedResponderIds = fromJson(
            rs.getString("declined_responder_ids"),
            new TypeReference<Set<String>>() {}
        );
        List<LocationBreadcrumb> locationHistory = fromJson(
            rs.getString("location_history"),
            new TypeReference<List<LocationBreadcrumb>>() {}
        );
        return new Incident(
            rs.getString("incident_id"),
            rs.getString("source_order_id"),
            rs.getString("victim_id"),
            rs.getString("victim_name"),
            rs.getString("victim_phone"),
            rs.getString("home_address"),
            emergencyContact,
            IncidentCategory.valueOf(rs.getString("incident_category")),
            PriorityLevel.valueOf(rs.getString("priority_level")),
            SuspectStatus.valueOf(rs.getString("suspect_status")),
            tacticalFlags,
            unrecognized,
            coordinates,
            rs.getString("full_address"),
            covertNotesHistory,
            IncidentStatus.valueOf(rs.getString("latest_report_status")),
            IncidentState.valueOf(rs.getString("state")),
            rs.getBoolean("needs_operator_review"),
            rs.getString("assigned_responder_id"),
            declinedResponderIds,
            readInstant(rs, "created_at"),
            readInstant(rs, "updated_at"),
            readInstant(rs, "dispatched_at"),
            readInstant(rs, "accepted_at"),
            readInstant(rs, "en_route_at"),
            readInstant(rs, "on_scene_at"),
            readInstant(rs, "resolved_at"),
            locationHistory != null ? locationHistory : List.of()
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
                "Failed to serialize incident JSON data", e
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
                "Failed to deserialize incident JSON data", e
            );
        }
    }
    private Timestamp toTimestamp(Instant instant) {
        return instant != null ? Timestamp.from(instant) : null;
    }
    private Instant readInstant(ResultSet rs, String column)
        throws SQLException {
        Timestamp timestamp = rs.getTimestamp(column);
        return timestamp != null ? timestamp.toInstant() : null;
    }
}
