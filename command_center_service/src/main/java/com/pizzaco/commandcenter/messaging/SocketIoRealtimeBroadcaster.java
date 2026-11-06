package com.pizzaco.commandcenter.messaging;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.Incident;
import com.pizzaco.commandcenter.model.DomainModels.IncidentLocationUpdatedPayload;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.async.DeferredResult;

/**
 * Engine.IO v4 / Socket.IO v4 compatible real-time broadcaster for {@code command_center_web_app}.
 *
 * <p>Emits {@code incident:created}, {@code incident:updated}, {@code responder:updated},
 * and {@code dispatch:assigned} events in real time to connected Socket.IO clients.
 */
@Component
public class SocketIoRealtimeBroadcaster implements RealtimeEventBroadcaster {

    private static final Logger log = LoggerFactory.getLogger(SocketIoRealtimeBroadcaster.class);

    public static final String EVENT_INCIDENT_CREATED = "incident:created";
    public static final String EVENT_INCIDENT_UPDATED = "incident:updated";
    public static final String EVENT_INCIDENT_LOCATION_UPDATED = "incident:location-updated";
    public static final String EVENT_RESPONDER_UPDATED = "responder:updated";
    public static final String EVENT_DISPATCH_ASSIGNED = "dispatch:assigned";
    public static final String EVENT_DISPATCH_STATUS_CHANGED = "dispatch:status-changed";

    private static final String RECORD_SEPARATOR = "\u001e";
    private static final long POLL_TIMEOUT_MS = 20_000L;
    private static final Duration PING_INTERVAL = Duration.ofSeconds(15);
    private static final Duration SESSION_TTL = Duration.ofMinutes(2);
    private static final MediaType TEXT_PLAIN_UTF8 =
        new MediaType("text", "plain", StandardCharsets.UTF_8);

    private final ObjectMapper objectMapper;
    private final Map<String, ClientSession> sessions = new ConcurrentHashMap<>();

    public SocketIoRealtimeBroadcaster(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    @Override
    public void broadcastIncidentCreated(Incident incident) {
        if (incident == null) {
            return;
        }
        emit(EVENT_INCIDENT_CREATED, incident);
    }

    @Override
    public void broadcastIncidentUpdated(Incident incident) {
        if (incident == null) {
            return;
        }
        emit(EVENT_INCIDENT_UPDATED, incident);
    }

    @Override
    public void broadcastIncidentLocationUpdated(IncidentLocationUpdatedPayload payload) {
        if (payload == null) {
            return;
        }
        emit(EVENT_INCIDENT_LOCATION_UPDATED, payload);
    }

    @Override
    public void broadcastResponderUpdated(ResponderUnit responder) {
        if (responder == null) {
            return;
        }
        emit(EVENT_RESPONDER_UPDATED, responder);
    }

    @Override
    public void broadcastDispatchAssigned(DispatchAssignment assignment) {
        if (assignment == null) {
            return;
        }
        emit(EVENT_DISPATCH_ASSIGNED, assignment);
        emit(EVENT_DISPATCH_STATUS_CHANGED, assignment);
    }

    /**
     * Emits a Socket.IO EVENT packet ({@code 42["eventName", payload]}) to all active sessions.
     */
    public void emit(String eventName, Object payload) {
        evictExpiredSessions();
        try {
            String jsonArray = objectMapper.writeValueAsString(List.of(eventName, payload));
            String packet = "42" + jsonArray;
            int delivered = 0;
            for (ClientSession session : sessions.values()) {
                if (session.enqueueIfConnected(packet)) {
                    delivered++;
                }
            }
            if (!EVENT_RESPONDER_UPDATED.equals(eventName)
                && !EVENT_INCIDENT_LOCATION_UPDATED.equals(eventName)) {
                log.info("Broadcasted Socket.IO event={} to {} connected client(s)", eventName, delivered);
            } else {
                log.debug("Broadcasted Socket.IO event={} to {} connected client(s)", eventName, delivered);
            }
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize Socket.IO event={}", eventName, e);
        }
    }

    /**
     * Handles Engine.IO v4 GET polling requests (both initial handshake and subsequent long-polls).
     */
    public DeferredResult<ResponseEntity<String>> handlePollingGet(String sid) {
        evictExpiredSessions();

        if (sid == null || sid.isBlank()) {
            String newSid = generateSid();
            ClientSession session = new ClientSession(newSid);
            sessions.put(newSid, session);

            String openPayload = String.format(
                "0{\"sid\":\"%s\",\"upgrades\":[],\"pingInterval\":25000,\"pingTimeout\":20000,\"maxPayload\":1000000}",
                newSid
            );
            DeferredResult<ResponseEntity<String>> immediate = new DeferredResult<>(POLL_TIMEOUT_MS);
            immediate.setResult(textResponse(openPayload));
            return immediate;
        }

        ClientSession session = sessions.get(sid);
        if (session == null) {
            DeferredResult<ResponseEntity<String>> unknown = new DeferredResult<>(POLL_TIMEOUT_MS);
            unknown.setResult(
                ResponseEntity.status(HttpStatus.BAD_REQUEST)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body("{\"code\":1,\"message\":\"Session ID unknown\"}")
            );
            return unknown;
        }

        session.touch();
        DeferredResult<ResponseEntity<String>> deferred = new DeferredResult<>(POLL_TIMEOUT_MS);
        deferred.onTimeout(() -> session.completeOnTimeout(deferred));
        session.attachPoll(deferred);
        return deferred;
    }

    /**
     * Handles Engine.IO v4 POST packet frames from a connected client.
     */
    public ResponseEntity<String> handlePollingPost(String sid, String body) {
        if (sid == null || sid.isBlank()) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"code\":1,\"message\":\"Session ID unknown\"}");
        }

        ClientSession session = sessions.get(sid);
        if (session == null) {
            return ResponseEntity.status(HttpStatus.BAD_REQUEST)
                .contentType(MediaType.APPLICATION_JSON)
                .body("{\"code\":1,\"message\":\"Session ID unknown\"}");
        }

        session.touch();
        if (body != null && !body.isEmpty()) {
            String[] packets = body.split(RECORD_SEPARATOR);
            for (String rawPacket : packets) {
                String packet = rawPacket.trim();
                if (packet.isEmpty()) {
                    continue;
                }
                if (packet.startsWith("40")) {
                    // Socket.IO CONNECT to default namespace -> acknowledge with 40{"sid":"..."}
                    session.markNamespaceConnected();
                    session.enqueueOrFlush("40{\"sid\":\"" + session.sid() + "\"}");
                    log.info("Socket.IO client connected sid={} (active sessions={})", session.sid(), sessions.size());
                } else if ("2".equals(packet)) {
                    // Client Engine.IO ping -> respond with Engine.IO pong (3)
                    session.enqueueOrFlush("3");
                } else if ("3".equals(packet)) {
                    // Client Engine.IO pong -> keepalive acknowledged
                    session.touch();
                } else if ("1".equals(packet) || packet.startsWith("41")) {
                    // Client disconnect
                    sessions.remove(sid);
                    session.close();
                    log.info("Socket.IO client disconnected sid={} (active sessions={})", sid, sessions.size());
                }
            }
        }

        return textResponse("ok");
    }

    public int getActiveSessionCount() {
        evictExpiredSessions();
        return sessions.size();
    }

    private void evictExpiredSessions() {
        Instant cutoff = Instant.now().minus(SESSION_TTL);
        sessions.entrySet().removeIf(entry -> entry.getValue().lastActiveAt().isBefore(cutoff));
    }

    private static String generateSid() {
        return UUID.randomUUID().toString().replace("-", "").substring(0, 20);
    }

    private static ResponseEntity<String> textResponse(String body) {
        return ResponseEntity.ok()
            .contentType(TEXT_PLAIN_UTF8)
            .body(body);
    }

    private static final class ClientSession {
        private final String sid;
        private final Deque<String> outboundQueue = new ArrayDeque<>();
        private DeferredResult<ResponseEntity<String>> pendingPoll;
        private volatile boolean namespaceConnected;
        private volatile Instant lastActiveAt = Instant.now();
        private volatile Instant lastPingSentAt = Instant.now();

        ClientSession(String sid) {
            this.sid = sid;
        }

        String sid() {
            return sid;
        }

        Instant lastActiveAt() {
            return lastActiveAt;
        }

        void touch() {
            this.lastActiveAt = Instant.now();
        }

        synchronized void markNamespaceConnected() {
            this.namespaceConnected = true;
            touch();
        }

        synchronized boolean enqueueIfConnected(String packet) {
            if (!namespaceConnected) {
                return false;
            }
            enqueueOrFlush(packet);
            return true;
        }

        synchronized void enqueueOrFlush(String packet) {
            touch();
            outboundQueue.addLast(packet);
            if (pendingPoll != null && !pendingPoll.isSetOrExpired()) {
                DeferredResult<ResponseEntity<String>> poll = pendingPoll;
                pendingPoll = null;
                poll.setResult(textResponse(drainPackets()));
            }
        }

        synchronized void attachPoll(DeferredResult<ResponseEntity<String>> poll) {
            touch();
            if (!outboundQueue.isEmpty()) {
                poll.setResult(textResponse(drainPackets()));
                return;
            }
            if (pendingPoll != null && !pendingPoll.isSetOrExpired()) {
                pendingPoll.setResult(textResponse("6")); // Engine.IO noop for superseded poll
            }
            this.pendingPoll = poll;
        }

        synchronized void completeOnTimeout(DeferredResult<ResponseEntity<String>> timedOutPoll) {
            if (this.pendingPoll == timedOutPoll) {
                this.pendingPoll = null;
            }
            if (!timedOutPoll.isSetOrExpired()) {
                // Always include Engine.IO ping ("2") on poll timeout to maintain client heartbeat
                lastPingSentAt = Instant.now();
                outboundQueue.addFirst("2");
                timedOutPoll.setResult(textResponse(drainPackets()));
            }
        }

        synchronized void close() {
            outboundQueue.clear();
            if (pendingPoll != null && !pendingPoll.isSetOrExpired()) {
                pendingPoll.setResult(textResponse("1"));
                pendingPoll = null;
            }
        }

        private String drainPackets() {
            Instant now = Instant.now();
            List<String> drained = new ArrayList<>(outboundQueue.size() + 1);
            // Ensure Engine.IO v4 client receives a "2" ping packet at least every PING_INTERVAL
            // even when frequent responder:updated messages complete polls before POLL_TIMEOUT_MS
            if (Duration.between(lastPingSentAt, now).compareTo(PING_INTERVAL) >= 0
                && !outboundQueue.contains("2")) {
                drained.add("2");
                lastPingSentAt = now;
            }
            while (!outboundQueue.isEmpty()) {
                String next = outboundQueue.pollFirst();
                if ("2".equals(next)) {
                    lastPingSentAt = now;
                }
                drained.add(next);
            }
            return String.join(RECORD_SEPARATOR, drained);
        }
    }
}
