package com.pizzaco.responder.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pizzaco.responder.model.ArchiveModels.ActivityLogEntry;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.repository.ResponderActivityLogRepository;
import java.time.Instant;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class ResponderArchiveServiceTest {

    private static final String PASSWORD = "Investigate-PizzaCo-2026";

    private ResponderActivityLogRepository repository;
    private ResponderArchiveService service;

    @BeforeEach
    void setUp() {
        repository = mock(ResponderActivityLogRepository.class);
        service = new ResponderArchiveService(repository, PASSWORD);
    }

    @Test
    void rejectsAMissingOrWrongPassword() {
        assertThatThrownBy(() -> service.verifyInvestigationPassword(null))
            .isInstanceOf(ArchiveAccessDeniedException.class);
        assertThatThrownBy(() -> service.verifyInvestigationPassword(""))
            .isInstanceOf(ArchiveAccessDeniedException.class);
        assertThatThrownBy(() -> service.verifyInvestigationPassword("wrong-password"))
            .isInstanceOf(ArchiveAccessDeniedException.class);
    }

    @Test
    void acceptsTheConfiguredPassword() {
        service.verifyInvestigationPassword(PASSWORD);
        service.verifyInvestigationPassword(" " + PASSWORD + " ");
    }

    @Test
    void listsArchiveSummariesFromTheRepository() {
        ArchivedIncidentSummary summary = summary("inc-1");
        when(repository.findArchiveSummaries()).thenReturn(List.of(summary));

        assertThat(service.getArchiveSummaries()).containsExactly(summary);
    }

    @Test
    void returnsTheFullLogForAnArchivedIncident() {
        ArchivedIncidentSummary summary = summary("inc-1");
        ActivityLogEntry entry = new ActivityLogEntry(
            "log-1", "responder1", "inc-1", "RESOLVED", null, null, null, null, Instant.now()
        );
        when(repository.findArchiveSummaryById("inc-1")).thenReturn(Optional.of(summary));
        when(repository.findLogEntriesForIncident("inc-1")).thenReturn(List.of(entry));

        var detail = service.getArchiveDetail("inc-1");

        assertThat(detail.summary()).isEqualTo(summary);
        assertThat(detail.entries()).containsExactly(entry);
    }

    @Test
    void anUnknownIncidentIsNotFound() {
        when(repository.findArchiveSummaryById("missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getArchiveDetail("missing"))
            .isInstanceOf(NoSuchElementException.class);
    }

    @Test
    void listsShiftSummariesFromTheRepository() {
        ArchivedShiftSummary shift = shiftSummary("shift-1");
        when(repository.findShiftSummaries()).thenReturn(List.of(shift));

        assertThat(service.getShiftSummaries()).containsExactly(shift);
    }

    @Test
    void returnsTheFullActionReportForAnArchivedShift() {
        ArchivedShiftSummary shift = shiftSummary("shift-1");
        ActivityLogEntry loginEntry = new ActivityLogEntry(
            "log-1", "responder1", null, "LOGIN", null, null, null, null, shift.loginAt()
        );
        when(repository.findShiftSummaryById("shift-1")).thenReturn(Optional.of(shift));
        when(repository.findLogEntriesBetween("responder1", shift.loginAt(), shift.logoutAt()))
            .thenReturn(List.of(loginEntry));

        var detail = service.getShiftDetail("shift-1");

        assertThat(detail.summary()).isEqualTo(shift);
        assertThat(detail.entries()).containsExactly(loginEntry);
    }

    @Test
    void anUnknownShiftIsNotFound() {
        when(repository.findShiftSummaryById("missing")).thenReturn(Optional.empty());

        assertThatThrownBy(() -> service.getShiftDetail("missing"))
            .isInstanceOf(NoSuchElementException.class);
    }

    private static ArchivedShiftSummary shiftSummary(String shiftId) {
        Instant now = Instant.now();
        return new ArchivedShiftSummary(
            shiftId, "responder1", "Alex Chen", "UNIT-101", now.minusSeconds(3600), now, now, 7
        );
    }

    private static ArchivedIncidentSummary summary(String incidentId) {
        Instant now = Instant.now();
        return new ArchivedIncidentSummary(
            incidentId, "responder1", "order-1", "PRIORITY_1_CRITICAL_IMMEDIATE", "VIOLENT_ASSAULT",
            "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER", java.util.Map.of("name", "Jane Doe"),
            now, now, now, 5
        );
    }
}
