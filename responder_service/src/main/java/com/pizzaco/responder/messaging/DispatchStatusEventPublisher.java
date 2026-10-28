package com.pizzaco.responder.messaging;

import com.pizzaco.responder.model.ResponderModels.DispatchStatusChangedEvent;

/**
 * Segregated publisher interface (ISP/DIP) for responder dispatch status transitions.
 */
public interface DispatchStatusEventPublisher {
    void publishDispatchStatusChanged(DispatchStatusChangedEvent event);
}
