package com.pizzaco.commandcenter.messaging;

import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.IncidentLocationUpdatedPayload;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;

/**
 * Outbound real-time event broadcaster abstraction for pushing live incident,
 * responder, caller location, and dispatch status updates to {@code command_center_web_app} over Socket.IO.
 */
public interface RealtimeEventBroadcaster {

    RealtimeEventBroadcaster NO_OP = new RealtimeEventBroadcaster() {
        @Override
        public void broadcastIncidentCreated(Incident incident) {}

        @Override
        public void broadcastIncidentUpdated(Incident incident) {}

        @Override
        public void broadcastIncidentLocationUpdated(IncidentLocationUpdatedPayload payload) {}

        @Override
        public void broadcastResponderUpdated(ResponderUnit responder) {}

        @Override
        public void broadcastDispatchAssigned(DispatchAssignment assignment) {}
    };

    void broadcastIncidentCreated(Incident incident);

    void broadcastIncidentUpdated(Incident incident);

    default void broadcastIncidentLocationUpdated(IncidentLocationUpdatedPayload payload) {}

    void broadcastResponderUpdated(ResponderUnit responder);

    void broadcastDispatchAssigned(DispatchAssignment assignment);
}
