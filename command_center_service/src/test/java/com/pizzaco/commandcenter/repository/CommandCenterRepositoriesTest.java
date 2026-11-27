package com.pizzaco.commandcenter.repository;

import static com.pizzaco.commandcenter.repository.ScriptedJdbc.cols;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.LocationBreadcrumb;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.IncidentCategory;
import com.pizzaco.commandcenter.model.IncidentState;
import com.pizzaco.commandcenter.model.IncidentStatus;
import com.pizzaco.commandcenter.model.KafkaEvents.Coordinates;
import com.pizzaco.commandcenter.model.KafkaEvents.EmergencyContact;
import com.pizzaco.commandcenter.model.PriorityLevel;
import com.pizzaco.commandcenter.model.ResponderState;
import com.pizzaco.commandcenter.model.SuspectStatus;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class CommandCenterRepositoriesTest {

    private static final Instant T0 = Instant.parse("2026-11-01T10:00:00Z");
    private static final Instant T1 = Instant.parse("2026-11-01T10:05:00Z");

    private final ScriptedJdbc db = new ScriptedJdbc();
    private final ObjectMapper json = new ObjectMapper().registerModule(new JavaTimeModule());

    @Nested
    class Incidents {

        private final IncidentRepository repository = new IncidentRepository(db.named, json);

        private Incident full() {
            return new Incident("inc-1", "ord-1", "v1", "Name", "555", "1 Home", new EmergencyContact("C", "556", "Friend"),
                IncidentCategory.MEDICAL_EMERGENCY, PriorityLevel.PRIORITY_2_URGENT, SuspectStatus.SUSPECT_FLED_SCENE,
                List.of("MULTIPLE_VICTIMS"), List.of("HAWAIIAN"), new Coordinates(51.0, -114.0, 5.0, T0), "1 Main",
                List.of("notes"), IncidentStatus.NEW_REPORT, IncidentState.DISPATCHED, true, "r1", Set.of("r2"),
                T0, T1, T1, null, null, null, null, List.of(new LocationBreadcrumb(51.0, -114.0, 5.0, T0)));
        }

        @Test
        void savingWritesEveryFieldAsColumnsAndJson() {
            repository.save(full());

            Map<String, Object> p = db.callsTo("INSERT INTO incidents").get(0).params();
            assertThat(p).containsEntry("incidentId", "inc-1").containsEntry("priorityLevel", "PRIORITY_2_URGENT")
                .containsEntry("tacticalFlags", "[\"MULTIPLE_VICTIMS\"]").containsEntry("declinedResponderIds", "[\"r2\"]")
                .containsEntry("state", "DISPATCHED").containsEntry("needsOperatorReview", true)
                .containsEntry("createdAt", Timestamp.from(T0)).containsEntry("acceptedAt", null);
            assertThat((String) p.get("emergencyContact")).contains("\"relationship\":\"Friend\"");
            assertThat((String) p.get("coordinates")).contains("\"lat\":51.0");
        }

        @Test
        void missingCollectionsAreSavedAsEmptyJson() {
            Incident sparse = new Incident("inc-2", null, null, null, null, null, null, IncidentCategory.MEDICAL_EMERGENCY,
                PriorityLevel.PRIORITY_3_LOW, SuspectStatus.UNKNOWN, null, null, null, null, null,
                IncidentStatus.NEW_REPORT, IncidentState.TRIAGED, false, null, null, null, null, null, null, null, null,
                null, null);

            repository.save(sparse);

            Map<String, Object> p = db.callsTo("INSERT INTO incidents").get(0).params();
            assertThat(p).containsEntry("tacticalFlags", "[]").containsEntry("unrecognized", "[]")
                .containsEntry("covertNotesHistory", "[]").containsEntry("declinedResponderIds", "[]")
                .containsEntry("locationHistory", "[]").containsEntry("emergencyContact", null)
                .containsEntry("coordinates", null).containsEntry("createdAt", null);
        }

        private Map<String, Object> row(String id, boolean withJson) {
            Map<String, Object> r = cols("incident_id", id, "source_order_id", "ord-1", "victim_id", "v1",
                "victim_name", "Name", "victim_phone", "555", "home_address", "1 Home",
                "incident_category", "MEDICAL_EMERGENCY", "priority_level", "PRIORITY_2_URGENT",
                "suspect_status", "SUSPECT_FLED_SCENE", "full_address", "1 Main", "latest_report_status", "NEW_REPORT",
                "state", "DISPATCHED", "needs_operator_review", true, "assigned_responder_id", "r1",
                "created_at", T0, "updated_at", T1, "dispatched_at", T1);
            if (withJson) {
                r.put("emergency_contact", "{\"name\":\"C\",\"phone\":\"556\",\"relationship\":\"Friend\"}");
                r.put("coordinates", "{\"lat\":51.0,\"lng\":-114.0,\"accuracyMeters\":5.0}");
                r.put("tactical_flags", "[\"MULTIPLE_VICTIMS\"]");
                r.put("unrecognized", "[]");
                r.put("covert_notes_history", "[\"notes\"]");
                r.put("declined_responder_ids", "[\"r2\"]");
                r.put("location_history", "[{\"lat\":51.0,\"lng\":-114.0}]");
            }
            return r;
        }

        @Test
        void readsIncidentsBackIncludingTheirJsonColumns() {
            db.rows("FROM incidents", List.of(row("inc-1", true), row("inc-2", false)));

            List<Incident> all = repository.findAll();

            Incident first = all.get(0);
            assertThat(first.emergencyContact().relationship()).isEqualTo("Friend");
            assertThat(first.coordinates().lat()).isEqualTo(51.0);
            assertThat(first.tacticalFlags()).containsExactly("MULTIPLE_VICTIMS");
            assertThat(first.declinedResponderIds()).containsExactly("r2");
            assertThat(first.locationHistory()).hasSize(1);
            assertThat(first.state()).isEqualTo(IncidentState.DISPATCHED);
            assertThat(first.needsOperatorReview()).isTrue();
            assertThat(first.dispatchedAt()).isEqualTo(T1);
            assertThat(first.acceptedAt()).isNull();
            Incident second = all.get(1);
            assertThat(second.emergencyContact()).isNull();
            assertThat(second.locationHistory()).isEmpty();

            assertThat(repository.findById("inc-1")).map(Incident::incidentId).contains("inc-1");
            assertThat(db.callsTo("WHERE incident_id").get(0).params()).containsEntry("incidentId", "inc-1");
        }

        @Test
        void anUnknownIncidentIsEmpty() {
            assertThat(repository.findById("nope")).isEmpty();
        }

        @Test
        void unreadableJsonIsReported() throws Exception {
            ObjectMapper broken = mock(ObjectMapper.class);
            when(broken.writeValueAsString(any())).thenThrow(new JsonProcessingException("bad") {});
            when(broken.readValue(anyString(), any(TypeReference.class))).thenThrow(new JsonProcessingException("bad") {});
            IncidentRepository failing = new IncidentRepository(db.named, broken);

            assertThatThrownBy(() -> failing.save(full())).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("serialize");
            db.rows("FROM incidents", List.of(row("inc-1", true)));
            assertThatThrownBy(failing::findAll).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("deserialize");
        }
    }

    @Nested
    class Responders {

        private final ResponderRepository repository = new ResponderRepository(db.named);

        @Test
        void savesAndReadsUnitsWithOptionalFields() {
            ResponderUnit unit = new ResponderUnit("r1", "R1", ResponderState.UNAVAILABLE, 51.0, -114.0, null, T0, T1,
                "Flat tyre", T1);
            repository.save(unit);
            repository.save(new ResponderUnit("r2", "R2", ResponderState.OFF_DUTY, null, null, null, T0));

            assertThat(db.callsTo("responders").get(0).params()).containsEntry("responderId", "r1")
                .containsEntry("state", "UNAVAILABLE").containsEntry("unavailableUntil", Timestamp.from(T1));
            assertThat(db.callsTo("responders").get(1).params()).containsEntry("lastSeenAt", null);

            db.rows("FROM responders", List.of(
                cols("responder_id", "r1", "callsign", "R1", "state", "UNAVAILABLE", "lat", 51.0, "lng", -114.0,
                    "updated_at", T0, "last_seen_at", T1, "unavailable_reason", "Flat tyre", "unavailable_until", T1),
                cols("responder_id", "r2", "callsign", "R2", "state", "OFF_DUTY", "updated_at", T0)));

            List<ResponderUnit> all = repository.findAll();
            assertThat(all.get(0)).isEqualTo(unit);
            assertThat(all.get(1).lat()).isNull();
            assertThat(all.get(1).lastSeenAt()).isNull();
            assertThat(repository.findById("r1")).contains(unit);
        }

        @Test
        void anUnknownUnitIsEmpty() {
            assertThat(repository.findById("nope")).isEmpty();
        }
    }

    @Nested
    class Assignments {

        private final DispatchAssignmentRepository repository = new DispatchAssignmentRepository(db.named);

        @Test
        void savesAndReadsTheAssignmentLog() {
            DispatchAssignment a = new DispatchAssignment("a1", "inc-1", "ord-1", "r1", PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE,
                IncidentCategory.VIOLENT_ASSAULT, "DISPATCHED", null, 1.5, T0, T1);
            repository.save(a);

            assertThat(db.callsTo("dispatch_assignments").get(0).params()).containsEntry("assignmentId", "a1")
                .containsEntry("distanceKm", 1.5).containsEntry("assignedAt", Timestamp.from(T0));

            db.rows("FROM dispatch_assignments", List.of(
                cols("assignment_id", "a1", "incident_id", "inc-1", "order_id", "ord-1", "responder_id", "r1",
                    "priority_level", "PRIORITY_1_CRITICAL_IMMEDIATE", "incident_category", "VIOLENT_ASSAULT",
                    "status", "DISPATCHED", "distance_km", 1.5, "assigned_at", T0, "updated_at", T1),
                cols("assignment_id", "a2", "incident_id", "inc-1", "order_id", "ord-1", "responder_id", "r1",
                    "priority_level", "PRIORITY_3_LOW", "incident_category", "MEDICAL_EMERGENCY",
                    "status", "CANCELLED", "reason", "pin", "assigned_at", T0, "updated_at", T1)));

            List<DispatchAssignment> all = repository.findAll();
            assertThat(all.get(0)).isEqualTo(a);
            assertThat(all.get(1).distanceKm()).isNull();
            assertThat(all.get(1).reason()).isEqualTo("pin");
        }
    }
}
