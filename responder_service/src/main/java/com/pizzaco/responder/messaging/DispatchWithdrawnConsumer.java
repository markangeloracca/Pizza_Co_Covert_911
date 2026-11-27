package com.pizzaco.responder.messaging;

import com.pizzaco.responder.model.ResponderModels.DispatchWithdrawnEvent;
import com.pizzaco.responder.service.ResponderDispatchOperations;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Closes a dispatch on the responder's devices when the command center takes the call away. */
@Component
public class DispatchWithdrawnConsumer {

    private static final Logger log = LoggerFactory.getLogger(DispatchWithdrawnConsumer.class);

    private final ResponderDispatchOperations responderDispatchOperations;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();

    public DispatchWithdrawnConsumer(ResponderDispatchOperations responderDispatchOperations) {
        this.responderDispatchOperations = responderDispatchOperations;
    }

    @KafkaListener(
        topics = "${app.kafka.topics.dispatches-withdrawn:dispatches.withdrawn}",
        groupId = "${spring.kafka.consumer.group-id:responder-service-dispatch-group}",
        // The consumer's default payload type is DispatchAssignedEvent; this topic carries another.
        properties = "spring.json.value.default.type=com.pizzaco.responder.model.ResponderModels$DispatchWithdrawnEvent"
    )
    public void onDispatchWithdrawn(DispatchWithdrawnEvent event) {
        if (event == null || event.eventId() == null) {
            return;
        }
        if (!processedEventIds.add(event.eventId())) {
            log.info("Skipping duplicate dispatches.withdrawn eventId={}", event.eventId());
            return;
        }
        log.info("Received dispatch withdrawal eventId={} incidentId={} responderId={} reason={}",
            event.eventId(), event.incidentId(), event.responderId(), event.reason());
        responderDispatchOperations.recordWithdrawnDispatch(event);
    }
}
