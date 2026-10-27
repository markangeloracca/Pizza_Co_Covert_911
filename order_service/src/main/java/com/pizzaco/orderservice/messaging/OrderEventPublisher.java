package com.pizzaco.orderservice.messaging;

import com.pizzaco.orderservice.model.OrderPlacedEvent;

/**
 * Segregated publisher interface (ISP/DIP) for customer order lifecycle events.
 */
public interface OrderEventPublisher {
    void publishOrderEvent(OrderPlacedEvent event);
}
