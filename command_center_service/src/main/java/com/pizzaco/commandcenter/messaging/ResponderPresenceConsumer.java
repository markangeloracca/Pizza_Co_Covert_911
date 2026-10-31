package com.pizzaco.commandcenter.messaging;
import com.pizzaco.commandcenter.model.KafkaEvents.ResponderPresenceEvent;
import com.pizzaco.commandcenter.service.ResponderPresenceProcessor;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;
@Component
public class ResponderPresenceConsumer {
    private static final Logger log = LoggerFactory.getLogger(ResponderPresenceConsumer.class);
    private final ResponderPresenceProcessor responderPresenceProcessor;
    private final Set<String> processedEventIds = ConcurrentHashMap.newKeySet();
    public ResponderPresenceConsumer(ResponderPresenceProcessor responderPresenceProcessor) {
        this.responderPresenceProcessor = responderPresenceProcessor;
    }
    @KafkaListener(
        topics = "${app.kafka.topics.responders-presence-updated:responders.presence-updated}",
        groupId = "${spring.kafka.consumer.group-id:command-center-dispatch-group}",
        containerFactory = "responderPresenceListenerContainerFactory"
    )
    public void onResponderPresenceUpdated(ResponderPresenceEvent event) {
        if (event == null || event.responderId() == null) {
            return;
        }
        if (event.eventId() != null && processedEventIds.contains(event.eventId())) {
            log.info("Skipping duplicate responders.presence-updated eventId={}", event.eventId());
            return;
        }
        responderPresenceProcessor.handleResponderPresence(event);
        if (event.eventId() != null) {
            processedEventIds.add(event.eventId());
        }
    }
}