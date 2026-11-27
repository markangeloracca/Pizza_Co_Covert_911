package com.pizzaco.orderservice.messaging;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;

import com.pizzaco.orderservice.model.DispatchEvents.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.model.OrderPlacedEvent;
import com.pizzaco.orderservice.service.CovertOrderTracker;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.kafka.core.KafkaTemplate;

class OrderMessagingTest {

    private final CovertOrderTracker tracker = mock(CovertOrderTracker.class);
    private final DispatchProgressConsumer consumer = new DispatchProgressConsumer(tracker);

    @Test
    void assignmentsAreForwardedOnceEach() {
        DispatchAssignedEvent event = new DispatchAssignedEvent("e1", "inc", "o1", "r1");
        consumer.onDispatchAssigned(event);
        consumer.onDispatchAssigned(event);
        consumer.onDispatchAssigned(null);
        DispatchAssignedEvent noId = new DispatchAssignedEvent(null, "inc", "o1", "r1");
        consumer.onDispatchAssigned(noId);
        consumer.onDispatchAssigned(noId);

        verify(tracker, times(1)).onDispatchAssigned(event);
        verify(tracker, times(2)).onDispatchAssigned(noId);
    }

    @Test
    void statusChangesAreForwardedOnceEach() {
        DispatchStatusChangedEvent event = new DispatchStatusChangedEvent("e2", "inc", "o1", "r1", "ACCEPTED");
        consumer.onDispatchStatusChanged(event);
        consumer.onDispatchStatusChanged(event);
        consumer.onDispatchStatusChanged(null);

        verify(tracker, times(1)).onDispatchStatusChanged(any());
    }

    @Test
    @SuppressWarnings("unchecked")
    void ordersAreKeyedByUserOrElseByOrder() {
        KafkaTemplate<String, Object> template = mock(KafkaTemplate.class);
        OrderKafkaProducer producer = new OrderKafkaProducer(template, "orders.placed");
        OrderPlacedEvent.UserPayload user = new OrderPlacedEvent.UserPayload("u1", null, null, null, null, null);
        OrderPlacedEvent.UserPayload anonymous = new OrderPlacedEvent.UserPayload(null, null, null, null, null, null);

        OrderPlacedEvent withUser = event(user);
        OrderPlacedEvent withAnonymous = event(anonymous);
        OrderPlacedEvent withoutUser = event(null);
        producer.publishOrderEvent(withUser);
        producer.publishOrderEvent(withAnonymous);
        producer.publishOrderEvent(withoutUser);

        verify(template).send("orders.placed", "u1", withUser);
        verify(template).send("orders.placed", "o1", withAnonymous);
        verify(template).send("orders.placed", "o1", withoutUser);
    }

    private static OrderPlacedEvent event(OrderPlacedEvent.UserPayload user) {
        return new OrderPlacedEvent("e", "ORDER_PLACED", Instant.now(), "o1", "DELIVERY", user, null, List.of(),
            List.of(), null, null);
    }

    @Test
    void nothingIsForwardedForNullEvents() {
        DispatchProgressConsumer fresh = new DispatchProgressConsumer(tracker);
        fresh.onDispatchAssigned(null);
        fresh.onDispatchStatusChanged(null);
        verifyNoInteractions(tracker);
    }
}
