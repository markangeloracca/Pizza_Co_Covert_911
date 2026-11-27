package com.pizzaco.responder.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedIncidentSummary;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftDetail;
import com.pizzaco.responder.model.ArchiveModels.ArchivedShiftSummary;
import com.pizzaco.responder.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;
import com.pizzaco.responder.service.ArchiveAccessDeniedException;
import com.pizzaco.responder.service.ResponderArchiveOperations;
import com.pizzaco.responder.service.ResponderDispatchOperations;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The controllers only pass the signed-in responder and request through; these check the wiring. */
class ResponderControllersDirectTest {

    private final ResponderDispatchOperations ops = mock(ResponderDispatchOperations.class);
    private final ResponderController controller = new ResponderController(ops);
    private final ResponderArchiveOperations archive = mock(ResponderArchiveOperations.class);
    private final ResponderArchiveController archiveController = new ResponderArchiveController(archive);
    private final DispatchStatusChangedEvent event = mock(DispatchStatusChangedEvent.class);

    @Test
    void loginAndLogoutAreLogged() {
        assertThat(controller.logSessionLogin("r1")).containsEntry("eventType", "LOGIN").containsEntry("responderId", "r1");
        assertThat(controller.logSessionLogout("r1", "Name", "CS-1")).containsEntry("eventType", "LOGOUT");
        verify(ops).recordLogin("r1");
        verify(ops).recordLogout("r1", "Name", "CS-1");
    }

    @Test
    void presenceAndDispatchActionsAreForwarded() {
        ResponderPresenceRequest presence = new ResponderPresenceRequest("AVAILABLE", 1.0, 2.0);
        ResponderPresenceEvent published = mock(ResponderPresenceEvent.class);
        DispatchDecisionRequest decision = new DispatchDecisionRequest("busy", null, null);
        DispatchStatusUpdateRequest update = new DispatchStatusUpdateRequest("EN_ROUTE", null, null);
        ResponderDispatchView view = mock(ResponderDispatchView.class);
        when(ops.updatePresence("r1", "CS-1", presence)).thenReturn(published);
        when(ops.getDispatchesForResponder("r1")).thenReturn(List.of(view));
        when(ops.acceptDispatch("r1", "inc-1", decision)).thenReturn(event);
        when(ops.declineDispatch("r1", "inc-1", decision)).thenReturn(event);
        when(ops.updateDispatchStatus("r1", "inc-1", update)).thenReturn(event);

        assertThat(controller.updatePresence("r1", "CS-1", presence)).isSameAs(published);
        assertThat(controller.getAssignedDispatches("r1")).containsExactly(view);
        assertThat(controller.acceptDispatch("inc-1", "r1", decision)).isSameAs(event);
        assertThat(controller.declineDispatch("inc-1", "r1", decision)).isSameAs(event);
        assertThat(controller.updateDispatchStatus("inc-1", "r1", update)).isSameAs(event);
    }

    @Test
    void everyArchiveReadChecksThePasswordFirst() {
        ArchivedIncidentSummary summary = mock(ArchivedIncidentSummary.class);
        ArchivedShiftSummary shift = mock(ArchivedShiftSummary.class);
        ArchivedIncidentDetail detail = mock(ArchivedIncidentDetail.class);
        ArchivedShiftDetail shiftDetail = mock(ArchivedShiftDetail.class);
        when(archive.getArchiveSummaries()).thenReturn(List.of(summary));
        when(archive.getArchiveDetail("inc-1")).thenReturn(detail);
        when(archive.getShiftSummaries()).thenReturn(List.of(shift));
        when(archive.getShiftDetail("s1")).thenReturn(shiftDetail);

        assertThat(archiveController.listArchive("pw")).containsExactly(summary);
        assertThat(archiveController.getArchiveDetail("inc-1", "pw")).isSameAs(detail);
        assertThat(archiveController.listShifts("pw")).containsExactly(shift);
        assertThat(archiveController.getShiftDetail("s1", "pw")).isSameAs(shiftDetail);
        verify(archive, org.mockito.Mockito.times(4)).verifyInvestigationPassword("pw");
    }

    @Test
    void aWrongPasswordStopsTheRead() {
        doThrow(new ArchiveAccessDeniedException("no")).when(archive).verifyInvestigationPassword("bad");

        assertThatThrownBy(() -> archiveController.listShifts("bad")).isInstanceOf(ArchiveAccessDeniedException.class);
        verify(archive, org.mockito.Mockito.never()).getShiftSummaries();
    }
}
