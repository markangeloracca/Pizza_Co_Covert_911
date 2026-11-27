package com.pizzaco.responder.repository;

import static com.pizzaco.responder.repository.ScriptedJdbc.cols;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.responder.model.ArchiveModels.ActivityLogEntry;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.StatusChange;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

class ResponderRepositoriesTest {

    private static final Instant T0 = Instant.parse("2026-11-01T10:00:00Z");
    private static final Instant T1 = Instant.parse("2026-11-01T10:05:00Z");
    private static final Instant T2 = Instant.parse("2026-11-01T10:30:00Z");

    private final ScriptedJdbc db = new ScriptedJdbc();
    private final ObjectMapper json = new ObjectMapper();

    @Nested
    class Dispatches {

        private final ResponderDispatchRepository repository = new ResponderDispatchRepository(db.named, json);

        private ResponderDispatchView dispatch(List<String> flags, List<StatusChange> history) {
            return new ResponderDispatchView("evt-1", "dispatches.assigned", T0, "inc-1", "ord-1", "responder1",
                "PRIORITY_1_CRITICAL_IMMEDIATE", "MEDICAL_EMERGENCY", "UNKNOWN", flags,
                Map.of("lat", 51.0), Map.of("name", "Test Caller"), "ACCEPTED", history, T0, T1);
        }

        @Test
        void savingUpsertsTheDispatchAndRewritesItsHistoryInOrder() {
            repository.save(dispatch(List.of("INDICATOR_BLEEDING"),
                List.of(new StatusChange("DISPATCHED", T0), new StatusChange("ACCEPTED", T1))));

            Map<String, Object> upsert = db.callsTo("INSERT INTO responder_dispatches").get(0).params();
            assertThat(upsert).containsEntry("tacticalFlags", "[\"INDICATOR_BLEEDING\"]")
                .containsEntry("location", "{\"lat\":51.0}")
                .containsEntry("subject", "{\"name\":\"Test Caller\"}")
                .containsEntry("occurredAt", Timestamp.from(T0))
                .containsEntry("status", "ACCEPTED");
            assertThat(db.callsTo("DELETE FROM dispatch_status_history")).hasSize(1);
            assertThat(db.callsTo("INSERT INTO dispatch_status_history"))
                .extracting(c -> List.of(c.params().get("sequenceNumber"), c.params().get("status")))
                .containsExactly(List.of(0, "DISPATCHED"), List.of(1, "ACCEPTED"));
        }

        @Test
        void missingFlagsAndHistoryAreSavedAsEmpty() {
            ResponderDispatchView bare = new ResponderDispatchView("e", "t", null, "inc-1", null, "r1", null, null,
                null, null, null, null, "DISPATCHED", null, null, null);

            repository.save(bare);

            Map<String, Object> upsert = db.callsTo("INSERT INTO responder_dispatches").get(0).params();
            assertThat(upsert).containsEntry("tacticalFlags", "[]").containsEntry("location", null)
                .containsEntry("occurredAt", null);
            assertThat(db.callsTo("INSERT INTO dispatch_status_history")).isEmpty();
        }

        @Test
        void readsEveryDispatchWithItsHistory() {
            db.rows("FROM responder_dispatches", List.of(
                cols("responder_id", "r1", "incident_id", "inc-1", "event_id", "e1", "event_type", "dispatches.assigned",
                    "occurred_at", T0, "order_id", "ord-1", "priority_level", "P1", "incident_category", "MEDICAL",
                    "suspect_status", "UNKNOWN", "tactical_flags", "[\"MULTIPLE_VICTIMS\"]",
                    "location", "{\"lat\":51.0}", "subject", "{\"name\":\"X\"}", "status", "EN_ROUTE",
                    "received_at", T0, "updated_at", T1),
                cols("responder_id", "r2", "incident_id", "inc-2", "status", "DISPATCHED")));
            db.rows("FROM dispatch_status_history", List.of(cols("status", "DISPATCHED", "changed_at", T0)));

            List<ResponderDispatchView> all = repository.findAll();

            assertThat(all).hasSize(2);
            ResponderDispatchView first = all.get(0);
            assertThat(first.tacticalFlags()).containsExactly("MULTIPLE_VICTIMS");
            assertThat(first.location()).containsEntry("lat", 51.0);
            assertThat(first.subject()).containsEntry("name", "X");
            assertThat(first.occurredAt()).isEqualTo(T0);
            assertThat(first.statusHistory()).containsExactly(new StatusChange("DISPATCHED", T0));
            ResponderDispatchView second = all.get(1);
            assertThat(second.tacticalFlags()).isEmpty();
            assertThat(second.location()).isNull();
            assertThat(second.receivedAt()).isNull();
        }

        @Test
        void unreadableJsonIsReported() throws Exception {
            ObjectMapper broken = mock(ObjectMapper.class);
            when(broken.writeValueAsString(any())).thenThrow(new JsonProcessingException("bad") {});
            when(broken.readValue(anyString(), any(TypeReference.class))).thenThrow(new JsonProcessingException("bad") {});
            ResponderDispatchRepository failing = new ResponderDispatchRepository(db.named, broken);

            assertThatThrownBy(() -> failing.save(dispatch(List.of(), List.of())))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("serialize");
            db.rows("FROM responder_dispatches", List.of(cols("tactical_flags", "x")));
            assertThatThrownBy(failing::findAll)
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("deserialize");
        }
    }

    @Nested
    class ActivityLog {

        private final ResponderActivityLogRepository repository = new ResponderActivityLogRepository(db.named, json);

        private final ArchivedIncidentSummary summary = new ArchivedIncidentSummary("inc-1", "r1", "ord-1", "P1",
            "MEDICAL", "UNKNOWN", Map.of("name", "X"), T0, T1, T2, 4);

        @Test
        void insertsALogEntry() {
            repository.insert(new ActivityLogEntry("log-1", "r1", "inc-1", "DISPATCH_STATUS", "ACCEPTED", null,
                51.0, -114.0, T0));

            assertThat(db.callsTo("INSERT INTO responder_activity_log").get(0).params())
                .containsEntry("logId", "log-1").containsEntry("lat", 51.0).containsEntry("occurredAt", Timestamp.from(T0));
        }

        @Test
        void archivingMarksTheLogAndUpsertsTheSummary() {
            repository.archiveIncident(summary);

            assertThat(db.callsTo("SET archived = TRUE").get(0).params()).containsEntry("incidentId", "inc-1");
            assertThat(db.callsTo("INSERT INTO responder_incident_archive").get(0).params())
                .containsEntry("subject", "{\"name\":\"X\"}").containsEntry("logEntryCount", 4)
                .containsEntry("resolvedAt", Timestamp.from(T1));
        }

        @Test
        void archivingWithoutASubjectStoresNull() {
            repository.archiveIncident(new ArchivedIncidentSummary("inc-1", "r1", null, null, null, null, null,
                null, null, null, 0));

            assertThat(db.callsTo("INSERT INTO responder_incident_archive").get(0).params())
                .containsEntry("subject", null).containsEntry("dispatchedAt", null);
        }

        @Test
        void countsEntriesAndTreatsNoAnswerAsZero() {
            assertThat(repository.countEntriesForIncident("inc-1")).isZero();
            db.scalar("SELECT COUNT(*)", 7);
            assertThat(repository.countEntriesForIncident("inc-1")).isEqualTo(7);
        }

        @Test
        void readsArchiveSummaries() {
            db.rows("FROM responder_incident_archive", List.of(
                cols("incident_id", "inc-1", "responder_id", "r1", "order_id", "ord-1", "priority_level", "P1",
                    "incident_category", "MEDICAL", "suspect_status", "UNKNOWN", "subject", "{\"name\":\"X\"}",
                    "dispatched_at", T0, "resolved_at", T1, "archived_at", T2, "log_entry_count", 4),
                cols("incident_id", "inc-2")));

            List<ArchivedIncidentSummary> all = repository.findArchiveSummaries();
            assertThat(all.get(0)).isEqualTo(summary);
            assertThat(all.get(1).subject()).isNull();
            assertThat(all.get(1).archivedAt()).isNull();

            assertThat(repository.findArchiveSummaryById("inc-1")).contains(summary);
        }

        @Test
        void anUnknownArchiveIsEmpty() {
            assertThat(repository.findArchiveSummaryById("nope")).isEmpty();
            assertThat(repository.findShiftSummaryById("nope")).isEmpty();
        }

        @Test
        void readsLogEntriesForAnIncidentAndForAShift() {
            db.rows("FROM responder_activity_log", List.of(cols("log_id", "log-1", "responder_id", "r1",
                "incident_id", "inc-1", "event_type", "LOGIN", "status", null, "reason", "r", "lat", 51.0,
                "lng", -114.0, "occurred_at", T0)));

            ActivityLogEntry expected = new ActivityLogEntry("log-1", "r1", "inc-1", "LOGIN", null, "r", 51.0, -114.0, T0);
            assertThat(repository.findLogEntriesForIncident("inc-1")).containsExactly(expected);
            assertThat(repository.findLogEntriesBetween("r1", T0, T2)).containsExactly(expected);
            assertThat(db.callsTo("occurred_at >= :from").get(0).params())
                .containsEntry("from", Timestamp.from(T0)).containsEntry("to", Timestamp.from(T2));
        }

        @Test
        void findsTheOpenShiftLogin() {
            assertThat(repository.findOpenShiftLoginAt("r1")).isEmpty();
            db.scalar("MAX(occurred_at) AS login_at", Timestamp.from(T0));
            assertThat(repository.findOpenShiftLoginAt("r1")).contains(T0);
        }

        @Test
        void insertsAndReadsShiftArchives() {
            ArchivedShiftSummary shift = new ArchivedShiftSummary("s1", "r1", "Name", "CS-1", T0, T1, T2, 3);
            repository.insertShiftArchive(shift);
            assertThat(db.callsTo("INSERT INTO responder_shift_archive").get(0).params())
                .containsEntry("shiftId", "s1").containsEntry("logoutAt", Timestamp.from(T1));

            db.rows("FROM responder_shift_archive", List.of(cols("shift_id", "s1", "responder_id", "r1",
                "responder_name", "Name", "responder_callsign", "CS-1", "login_at", T0, "logout_at", T1,
                "archived_at", T2, "log_entry_count", 3)));
            assertThat(repository.findShiftSummaries()).containsExactly(shift);
            assertThat(repository.findShiftSummaryById("s1")).contains(shift);
        }

        @Test
        void unreadableJsonIsReported() throws Exception {
            ObjectMapper broken = mock(ObjectMapper.class);
            when(broken.writeValueAsString(any())).thenThrow(new JsonProcessingException("bad") {});
            when(broken.readValue(anyString(), any(TypeReference.class))).thenThrow(new JsonProcessingException("bad") {});
            ResponderActivityLogRepository failing = new ResponderActivityLogRepository(db.named, broken);

            assertThatThrownBy(() -> failing.archiveIncident(summary)).isInstanceOf(IllegalStateException.class);
            db.rows("FROM responder_incident_archive", List.of(cols("subject", "x")));
            assertThatThrownBy(failing::findArchiveSummaries).isInstanceOf(IllegalStateException.class);
        }
    }
}
