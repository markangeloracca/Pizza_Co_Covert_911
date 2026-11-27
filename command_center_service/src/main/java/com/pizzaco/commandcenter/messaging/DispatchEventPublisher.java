package com.pizzaco.commandcenter.messaging;

import com.pizzaco.commandcenter.model.KafkaEvents.DispatchAssignedEvent;
import com.pizzaco.commandcenter.model.KafkaEvents.DispatchWithdrawnEvent;

/**
 * Segregated outbound publisher abstraction for dispatch assignment events (ISP / DIP).
 */
public interface DispatchEventPublisher {

    void publishDispatchAssigned(DispatchAssignedEvent event);

    void publishDispatchWithdrawn(DispatchWithdrawnEvent event);
}
