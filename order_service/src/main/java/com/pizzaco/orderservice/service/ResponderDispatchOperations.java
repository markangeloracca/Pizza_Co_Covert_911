package com.pizzaco.orderservice.service;

import com.pizzaco.orderservice.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchDecisionRequest;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusUpdateRequest;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceEvent;
import com.pizzaco.orderservice.model.ResponderModels.ResponderPresenceRequest;
import java.util.List;

public interface ResponderDispatchOperations {

    ResponderPresenceEvent updatePresence(
        String responderId,
        String callsign,
        ResponderPresenceRequest request
    );

    void recordAssignedDispatch(DispatchAssignedEvent assignedEvent);

    List<DispatchAssignedEvent> getDispatchesForResponder(String responderId);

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
