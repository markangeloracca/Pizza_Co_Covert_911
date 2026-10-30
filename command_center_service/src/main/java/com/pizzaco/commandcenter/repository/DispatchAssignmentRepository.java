package com.pizzaco.commandcenter.repository;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.IncidentCategory;
import com.pizzaco.commandcenter.model.PriorityLevel;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
@Repository
public class DispatchAssignmentRepository {
    private final NamedParameterJdbcTemplate jdbc;
    public DispatchAssignmentRepository(
        NamedParameterJdbcTemplate jdbc
    ) {
        this.jdbc = jdbc;
    }
    public void save(DispatchAssignment assignment) {
        String sql = """
            INSERT INTO dispatch_assignments (
                assignment_id,
                incident_id,
                order_id,
                responder_id,
                priority_level,
                incident_category,
                status,
                reason,
                distance_km,
                assigned_at,
                updated_at
            )
            VALUES (
                :assignmentId,
                :incidentId,
                :orderId,
                :responderId,
                :priorityLevel,
                :incidentCategory,
                :status,
                :reason,
                :distanceKm,
                :assignedAt,
                :updatedAt
            )
            ON CONFLICT (assignment_id)
            DO UPDATE SET
                incident_id = EXCLUDED.incident_id,
                order_id = EXCLUDED.order_id,
                responder_id = EXCLUDED.responder_id,
                priority_level = EXCLUDED.priority_level,
                incident_category = EXCLUDED.incident_category,
                status = EXCLUDED.status,
                reason = EXCLUDED.reason,
                distance_km = EXCLUDED.distance_km,
                assigned_at = EXCLUDED.assigned_at,
                updated_at = EXCLUDED.updated_at
            """;
        MapSqlParameterSource params = new MapSqlParameterSource()
            .addValue("assignmentId", assignment.assignmentId())
            .addValue("incidentId", assignment.incidentId())
            .addValue("orderId", assignment.orderId())
            .addValue("responderId", assignment.responderId())
            .addValue("priorityLevel", assignment.priorityLevel().name())
            .addValue("incidentCategory", assignment.incidentCategory().name())
            .addValue("status", assignment.status())
            .addValue("reason", assignment.reason())
            .addValue("distanceKm", assignment.distanceKm())
            .addValue(
                "assignedAt",
                Timestamp.from(assignment.assignedAt())
            )
            .addValue(
                "updatedAt",
                Timestamp.from(assignment.updatedAt())
            );
        jdbc.update(sql, params);
    }
    public List<DispatchAssignment> findAll() {
        String sql = """
            SELECT *
            FROM dispatch_assignments
            ORDER BY updated_at ASC, assignment_id ASC
            """;
        return jdbc.getJdbcTemplate().query(
            sql,
            this::mapAssignment
        );
    }
    private DispatchAssignment mapAssignment(
        ResultSet rs,
        int rowNum
    ) throws SQLException {
        return new DispatchAssignment(
            rs.getString("assignment_id"),
            rs.getString("incident_id"),
            rs.getString("order_id"),
            rs.getString("responder_id"),
            PriorityLevel.valueOf(rs.getString("priority_level")),
            IncidentCategory.valueOf(rs.getString("incident_category")),
            rs.getString("status"),
            rs.getString("reason"),
            readNullableDouble(rs, "distance_km"),
            rs.getTimestamp("assigned_at").toInstant(),
            rs.getTimestamp("updated_at").toInstant()
        );
    }
    private Double readNullableDouble(
        ResultSet rs,
        String column
    ) throws SQLException {
        double value = rs.getDouble(column);
        return rs.wasNull() ? null : value;
    }
}