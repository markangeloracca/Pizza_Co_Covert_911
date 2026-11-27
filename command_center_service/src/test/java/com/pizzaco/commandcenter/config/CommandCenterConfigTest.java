package com.pizzaco.commandcenter.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.commandcenter.controller.DispatchController;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.ManualAssignRequest;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.DomainModels.SimulateIncidentRequest;
import com.pizzaco.commandcenter.model.DomainModels.TriageOverrideRequest;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.service.DispatchOperations;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;

class CommandCenterConfigTest {

    private final CommandCenterExceptionHandler handler = new CommandCenterExceptionHandler();

    @Test
    void errorsKeepTheirMessageOrFallBackToADefault() {
        assertError(handler.handleNotFound(new NoSuchElementException("Incident not found: x")), HttpStatus.NOT_FOUND,
            "Incident not found: x");
        assertError(handler.handleNotFound(new NoSuchElementException()), HttpStatus.NOT_FOUND, "Resource not found");
        assertError(handler.handleConflict(new IllegalStateException("off duty")), HttpStatus.CONFLICT, "off duty");
        assertError(handler.handleConflict(new IllegalStateException()), HttpStatus.CONFLICT,
            "Not allowed in the current state");
        assertError(handler.handleBadRequest(new IllegalArgumentException("bad")), HttpStatus.BAD_REQUEST, "bad");
        assertError(handler.handleBadRequest(new IllegalArgumentException()), HttpStatus.BAD_REQUEST, "Invalid request");
    }

    private static void assertError(ResponseEntity<Map<String, Object>> response, HttpStatus status, String message) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).containsEntry("status", status.value()).containsEntry("message", message);
    }

    @Test
    void theDispatchControllerPassesRequestsThrough() {
        DispatchOperations ops = mock(DispatchOperations.class);
        DispatchController controller = new DispatchController(ops);
        Incident incident = mock(Incident.class);
        ResponderUnit unit = mock(ResponderUnit.class);
        DispatchAssignment assignment = mock(DispatchAssignment.class);
        TriageOverrideRequest triage = new TriageOverrideRequest(null, null, null, true, null);
        SimulateIncidentRequest simulate = mock(SimulateIncidentRequest.class);
        ResponderPresenceEvent presence = mock(ResponderPresenceEvent.class);
        when(ops.getIncidents("DISPATCHED", "P1", true)).thenReturn(List.of(incident));
        when(ops.getIncidentById("inc")).thenReturn(incident);
        when(ops.manualAssignResponder("inc", "r1")).thenReturn(incident);
        when(ops.triageOverride("inc", triage)).thenReturn(incident);
        when(ops.simulateIncident(simulate)).thenReturn(incident);
        when(ops.registerResponderPresence(presence)).thenReturn(unit);
        when(ops.getResponders()).thenReturn(List.of(unit));
        when(ops.getAssignments()).thenReturn(List.of(assignment));

        assertThat(controller.getIncidents("DISPATCHED", "P1", true)).containsExactly(incident);
        assertThat(controller.getIncident("inc")).isSameAs(incident);
        assertThat(controller.manualAssign("inc", new ManualAssignRequest("r1"))).isSameAs(incident);
        assertThat(controller.triageOverride("inc", triage)).isSameAs(incident);
        assertThat(controller.simulateIncident(simulate)).isSameAs(incident);
        assertThat(controller.registerResponderPresence(presence)).isSameAs(unit);
        assertThat(controller.getResponders()).containsExactly(unit);
        assertThat(controller.getAssignments()).containsExactly(assignment);
        verify(ops).manualAssignResponder("inc", "r1");
    }
}
