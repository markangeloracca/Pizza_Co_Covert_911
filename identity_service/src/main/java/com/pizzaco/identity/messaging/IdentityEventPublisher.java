package com.pizzaco.identity.messaging;

import com.pizzaco.identity.model.IdentityModels.IdentityVerificationCompletedEvent;

/**
 * Segregated outbound publisher interface (ISP/DIP), matching {@code OrderEventPublisher} and
 * {@code DispatchEventPublisher}: the core depends on this, and the Kafka adapter implements it.
 */
public interface IdentityEventPublisher {

    void publishVerificationCompleted(IdentityVerificationCompletedEvent event);
}
