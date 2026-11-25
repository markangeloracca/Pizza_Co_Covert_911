package com.pizzaco.responder.messaging;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
import com.pizzaco.responder.service.ResponderDispatchNotifier;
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
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.async.DeferredResult;

/**
 * Engine.IO v4 / Socket.IO v4 wire-protocol-compatible real-time broadcaster for
 * {@code responder_web_app}, hand-rolled on plain HTTP long-polling exactly like
 * {@code command_center_service}'s SocketIoRealtimeBroadcaster — but with each session bound to
 * the responder identity ({@code X-User-Id}, set by api-gateway from the responder's verified
 * Keycloak token) it was minted for, so a session id cannot be ridden by a different responder.
 */
@Component
public class ResponderSocketIoBroadcaster implements ResponderDispatchNotifier {

    private static final Logger log = LoggerFactory.getLogger(ResponderSocketIoBroadcaster.class);

    public static final String EVENT_SNAPSHOT = "snapshot";
    public static final String EVENT_ASSIGNED = "dispatch:assigned";
    public static final String EVENT_UPDATED = "dispatch:updated";
    public static final String EVENT_REVOKED = "dispatch:revoked";

    private static final String RECORD_SEPARATOR = "\u001e";
    private static final long POLL_TIMEOUT_MS = 20_000L;
    private static final Duration PING_INTERVAL = Duration.ofSeconds(15);
    private static final Duration SESSION_TTL = Duration.ofMinutes(2);
    private static final MediaType TEXT_PLAIN_UTF8 =
        new MediaType("text", "plain", StandardCharsets.UTF_8);
    private static final String UNKNOWN_SID_BODY =
        "{\"code\":1,\"message\":\"Session ID unknown\"}";

    public record Snapshot(Instant serverTime, List<ResponderDispatchView> dispatches) {}

    private final ObjectMapper objectMapper;
    private final Map<String, ClientSession> sessions = new ConcurrentHashMap<>();

    public ResponderSocketIoBroadcaster(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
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

    /**
     * Handles Engine.IO v4 GET polling requests (both initial handshake and subsequent long-polls).
     * {@code responderId} is the caller's verified identity for this request; a {@code sid} bound
     * to a different responder is treated as unknown rather than letting the poll through.
     */
    public DeferredResult<ResponseEntity<String>> handlePollingGet(String responderId, String sid) {
        evictExpiredSessions();

        if (sid == null || sid.isBlank()) {
            String newSid = generateSid();
            ClientSession session = new ClientSession(newSid, responderId);
            sessions.put(newSid, session);

            String openPayload = String.format(
                "0{\"sid\":\"%s\",\"upgrades\":[],\"pingInterval\":25000,\"pingTimeout\":20000,\"maxPayload\":1000000}",
                newSid
            );
            DeferredResult<ResponseEntity<String>> immediate = new DeferredResult<>(POLL_TIMEOUT_MS);
            immediate.setResult(textResponse(openPayload));
            return immediate;
        }

        ClientSession session = sessionFor(sid, responderId);
        if (session == null) {
            DeferredResult<ResponseEntity<String>> unknown = new DeferredResult<>(POLL_TIMEOUT_MS);
            unknown.setResult(unknownSidResponse());
            return unknown;
        }

        session.touch();
        DeferredResult<ResponseEntity<String>> deferred = new DeferredResult<>(POLL_TIMEOUT_MS);
        deferred.onTimeout(() -> session.completeOnTimeout(deferred));
        session.attachPoll(deferred);
        return deferred;
    }

    /**
     * Handles Engine.IO v4 POST packet frames from a connected client. The initial snapshot is
     * fetched lazily via {@code snapshotSupplier} only when the client's Socket.IO CONNECT ("40")
     * packet arrives, so this class never depends on the dispatch service directly (that would be
     * a circular bean dependency, since the dispatch service already depends on this notifier).
     */
    public ResponseEntity<String> handlePollingPost(
        String responderId,
        String sid,
        String body,
        Supplier<List<ResponderDispatchView>> snapshotSupplier
    ) {
        if (sid == null || sid.isBlank()) {
            return unknownSidResponse();
        }

        ClientSession session = sessionFor(sid, responderId);
        if (session == null) {
            return unknownSidResponse();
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
                    // Socket.IO CONNECT to default namespace -> ack, then this device's snapshot
                    session.markNamespaceConnected();
                    session.enqueueOrFlush("40{\"sid\":\"" + session.sid() + "\"}");
                    enqueueSnapshot(session, snapshotSupplier);
                    log.info("Responder {} connected to live dispatch stream sid={}", responderId, session.sid());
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
                    log.info("Responder {} disconnected sid={}", responderId, sid);
                }
            }
        }

        return textResponse("ok");
    }

    private void enqueueSnapshot(ClientSession session, Supplier<List<ResponderDispatchView>> snapshotSupplier) {
        try {
            String snapshotJson = objectMapper.writeValueAsString(
                List.of(EVENT_SNAPSHOT, new Snapshot(Instant.now(), snapshotSupplier.get()))
            );
            session.enqueueOrFlush("42" + snapshotJson);
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize snapshot for responder {}", session.responderId(), e);
        }
    }

    /** A session is only usable by the responder it was minted for. */
    private ClientSession sessionFor(String sid, String responderId) {
        ClientSession session = sessions.get(sid);
        if (session == null || !session.responderId().equals(responderId)) {
            return null;
        }
        return session;
    }

    private static ResponseEntity<String> unknownSidResponse() {
        return ResponseEntity.status(HttpStatus.BAD_REQUEST)
            .contentType(MediaType.APPLICATION_JSON)
            .body(UNKNOWN_SID_BODY);
    }

    /**
     * Emits a Socket.IO EVENT packet ({@code 42["eventName", payload]}) to every session belonging
     * to the given responder.
     */
    private void publish(String responderId, String eventName, Object payload) {
        evictExpiredSessions();
        try {
            String jsonArray = objectMapper.writeValueAsString(List.of(eventName, payload));
            String packet = "42" + jsonArray;
            int delivered = 0;
            for (ClientSession session : sessions.values()) {
                if (session.responderId().equals(responderId) && session.enqueueIfConnected(packet)) {
                    delivered++;
                }
            }
            log.info("Pushed {} to responder {} ({} device(s))", eventName, responderId, delivered);
        } catch (JsonProcessingException e) {
            log.error("Failed to serialize Socket.IO event={}", eventName, e);
        }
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
        private final String responderId;
        private final Deque<String> outboundQueue = new ArrayDeque<>();
        private DeferredResult<ResponseEntity<String>> pendingPoll;
        private volatile boolean namespaceConnected;
        private volatile Instant lastActiveAt = Instant.now();
        private volatile Instant lastPingSentAt = Instant.now();

        ClientSession(String sid, String responderId) {
            this.sid = sid;
            this.responderId = responderId;
        }

        String sid() {
            return sid;
        }

        String responderId() {
            return responderId;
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
            // even when frequent dispatch events complete polls before POLL_TIMEOUT_MS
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
