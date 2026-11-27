package com.pizzaco.responder.service;

import java.util.List;

import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.responder.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.model.ResponderModels.DispatchWithdrawnEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.responder.model.ResponderModels.ResponderPresenceRequest;

public interface ResponderDispatchOperations {

    ResponderPresenceEvent updatePresence(
        String responderId,
        String callsign,
        ResponderPresenceRequest request
    );

    /** Logs the start of a responder's shift (sign-in). */
    void recordLogin(String responderId);

    /** Logs the end of a responder's shift (sign-out) and archives the full shift action report. */
    void recordLogout(String responderId, String responderName, String responderCallsign);

    void recordAssignedDispatch(DispatchAssignedEvent assignedEvent);

    /** Closes the responder's dispatch as WITHDRAWN if it is still open, and tells their devices. */
    void recordWithdrawnDispatch(DispatchWithdrawnEvent withdrawnEvent);

    /** The responder's dispatches: active ones first, then newest. */
    List<ResponderDispatchView> getDispatchesForResponder(String responderId);

    DispatchStatusChangedEvent acceptDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    );

    DispatchStatusChangedEvent declineDispatch(
        String responderId,
        String dispatchId,
        DispatchDecisionRequest request
    );

    DispatchStatusChangedEvent updateDispatchStatus(
        String responderId,
        String dispatchId,
        DispatchStatusUpdateRequest request
    );
}
