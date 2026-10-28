package com.pizzaco.orderservice.messaging;

import com.pizzaco.orderservice.model.DispatchEvents.DispatchAssignedEvent;
import com.pizzaco.orderservice.model.DispatchEvents.DispatchStatusChangedEvent;
import com.pizzaco.orderservice.service.CovertOrderTracker;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Follows dispatches for the orders this service took, so the caller's pizza tracker reflects the response. */
@Component
public class DispatchProgressConsumer {

    private static final Logger log = LoggerFactory.getLogger(DispatchProgressConsumer.class);

    private final CovertOrderTracker covertOrderTracker;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    public DispatchProgressConsumer(CovertOrderTracker covertOrderTracker) {
        this.covertOrderTracker = covertOrderTracker;
    }

    @KafkaListener(
        topics = "${app.kafka.topics.dispatches-assigned:dispatches.assigned}",
        groupId = "${spring.kafka.consumer.group-id:order-service-tracker-group}",
        containerFactory = "dispatchAssignedListenerContainerFactory"
    )
    public void onDispatchAssigned(DispatchAssignedEvent event) {
        if (event == null || isDuplicate(event.eventId())) {
            return;
        }
        log.info("Dispatch assigned incidentId={} orderId={} responderId={}",
            event.incidentId(), event.orderId(), event.responderId());
        covertOrderTracker.onDispatchAssigned(event);
    }

    @KafkaListener(
        topics = "${app.kafka.topics.dispatches-status-changed:dispatches.status-changed}",
        groupId = "${spring.kafka.consumer.group-id:order-service-tracker-group}",
        containerFactory = "dispatchStatusListenerContainerFactory"
    )
    public void onDispatchStatusChanged(DispatchStatusChangedEvent event) {
        if (event == null || isDuplicate(event.eventId())) {
            return;
        }
        log.info("Dispatch status changed incidentId={} orderId={} status={}",
            event.incidentId(), event.orderId(), event.status());
        covertOrderTracker.onDispatchStatusChanged(event);
    }

    private boolean isDuplicate(String eventId) {
        if (eventId != null && !processedEventIds.add(eventId)) {
            log.info("Skipping duplicate dispatch eventId={}", eventId);
            return true;
        }
        return false;
    }
}
