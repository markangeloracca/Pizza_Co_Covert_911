package com.pizzaco.orderservice.messaging;

import com.pizzaco.orderservice.model.ResponderModels.DispatchStatusChangedEvent;

/**
 * Segregated publisher interface (ISP/DIP) for responder dispatch status transitions.
 */
public interface DispatchStatusEventPublisher {
    void publishDispatchStatusChanged(DispatchStatusChangedEvent event);
}
