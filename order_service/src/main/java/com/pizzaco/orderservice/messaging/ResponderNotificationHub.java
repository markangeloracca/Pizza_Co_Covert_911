package com.pizzaco.orderservice.messaging;

import java.io.IOException;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.MediaType;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import com.pizzaco.orderservice.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.orderservice.service.ResponderDispatchNotifier;

/**
 * Live connection to each responder's devices (Server-Sent Events). On connect a device gets a snapshot of
 * its dispatches, then every change as it happens. A keep-alive every 10 s detects dropped connections;
 * streams are recycled every 30 min and the app reconnects (and re-syncs from the snapshot) automatically.
 */
@Component
public class ResponderNotificationHub implements ResponderDispatchNotifier {

    public static final String EVENT_SNAPSHOT = "snapshot";
    public static final String EVENT_ASSIGNED = "dispatch:assigned";
    public static final String EVENT_UPDATED = "dispatch:updated";
    public static final String EVENT_REVOKED = "dispatch:revoked";

    static final Duration STREAM_LIFETIME = Duration.ofMinutes(30);

    private static final Logger log = LoggerFactory.getLogger(ResponderNotificationHub.class);

    public record Snapshot(Instant serverTime, List<ResponderDispatchView> dispatches) {}

    private final Map<String, Set<SseEmitter>> emittersByResponder = new ConcurrentHashMap<>();

    public SseEmitter connect(String responderId, List<ResponderDispatchView> currentDispatches) {
        SseEmitter emitter = new SseEmitter(STREAM_LIFETIME.toMillis());
        Set<SseEmitter> emitters = emittersByResponder.computeIfAbsent(responderId, id -> ConcurrentHashMap.newKeySet());
        emitters.add(emitter);
        Runnable remove = () -> emitters.remove(emitter);
        emitter.onCompletion(remove);
        emitter.onTimeout(() -> {
            remove.run();
            emitter.complete();
        });
        emitter.onError(error -> remove.run());

        send(responderId, emitter, EVENT_SNAPSHOT, new Snapshot(Instant.now(), currentDispatches));
        log.info("Responder {} connected to live dispatch stream ({} device(s))", responderId, emitters.size());
        return emitter;
    }

    @Override
    public void dispatchAssigned(ResponderDispatchView dispatch) {
        publish(dispatch.responderId(), EVENT_ASSIGNED, dispatch);
    }

    @Override
    public void dispatchUpdated(ResponderDispatchView dispatch) {
        publish(dispatch.responderId(), EVENT_UPDATED, dispatch);
    }

    @Override
    public void dispatchRevoked(ResponderDispatchView dispatch) {
        publish(dispatch.responderId(), EVENT_REVOKED, dispatch);
    }

    int connectedDevices(String responderId) {
        return emittersByResponder.getOrDefault(responderId, Set.of()).size();
    }

    @Scheduled(fixedRate = 10_000)
    void keepAlive() {
        emittersByResponder.forEach((responderId, emitters) -> emitters.forEach(emitter -> {
            try {
                emitter.send(SseEmitter.event().comment("keep-alive"));
            } catch (IOException | IllegalStateException e) {
                emitters.remove(emitter);
            }
        }));
    }

    private void publish(String responderId, String eventName, Object payload) {
        Set<SseEmitter> emitters = emittersByResponder.getOrDefault(responderId, Set.of());
        emitters.forEach(emitter -> send(responderId, emitter, eventName, payload));
        log.info("Pushed {} to responder {} ({} device(s))", eventName, responderId, emitters.size());
    }

    private void send(String responderId, SseEmitter emitter, String eventName, Object payload) {
        try {
            emitter.send(SseEmitter.event().name(eventName).data(payload, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException e) {
            // Device went away; its app reconnects and re-syncs from the snapshot
            emittersByResponder.getOrDefault(responderId, Set.of()).remove(emitter);
            emitter.completeWithError(e);
        }
    }
}
