package com.pizzaco.commandcenter.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.pizzaco.commandcenter.model.DomainModels.DispatchAssignment;
import com.pizzaco.commandcenter.model.DomainModels.IncidentLocationUpdatedPayload;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.IncidentCategory;
import com.pizzaco.commandcenter.model.PriorityLevel;
import com.pizzaco.commandcenter.model.ResponderState;
import java.lang.reflect.Field;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.context.request.async.DeferredResult;
import org.springframework.web.context.request.async.DeferredResultTimeouts;

/** The dashboard's Engine.IO long-polling protocol, driven directly without a servlet container. */
class SocketIoRealtimeBroadcasterTest {

    private static final String RS = "\u001e";

    private final ObjectMapper json = new ObjectMapper().registerModule(new JavaTimeModule());
    private final SocketIoRealtimeBroadcaster broadcaster = new SocketIoRealtimeBroadcaster(json);

    @SuppressWarnings("unchecked")
    private static String body(DeferredResult<ResponseEntity<String>> result) {
        assertThat(result.hasResult()).isTrue();
        return ((ResponseEntity<String>) result.getResult()).getBody();
    }

    private String handshake() {
        String open = body(broadcaster.handlePollingGet(null));
        Matcher m = Pattern.compile("\"sid\":\"([^\"]+)\"").matcher(open);
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private String connect() {
        String sid = handshake();
        broadcaster.handlePollingPost(sid, "40");
        assertThat(body(broadcaster.handlePollingGet(sid))).isEqualTo("40{\"sid\":\"" + sid + "\"}");
        return sid;
    }

    private static ResponderUnit unit() {
        return new ResponderUnit("r1", "R1", ResponderState.AVAILABLE, 1.0, 2.0, null, Instant.now());
    }

    @Test
    void nullPayloadsAreNotBroadcast() {
        String sid = connect();

        broadcaster.broadcastIncidentCreated(null);
        broadcaster.broadcastIncidentUpdated(null);
        broadcaster.broadcastIncidentLocationUpdated(null);
        broadcaster.broadcastResponderUpdated(null);
        broadcaster.broadcastDispatchAssigned(null);

        assertThat(broadcaster.handlePollingGet(sid).hasResult()).isFalse();
    }

    @Test
    void everyEventTypeReachesConnectedDashboards() {
        String sid = connect();
        String notConnected = handshake();

        broadcaster.broadcastResponderUpdated(unit());
        broadcaster.broadcastIncidentLocationUpdated(new IncidentLocationUpdatedPayload("inc", "v", "o", null,
            List.of(), Instant.now()));
        broadcaster.broadcastDispatchAssigned(new DispatchAssignment("a", "inc", "o", "r1",
            PriorityLevel.PRIORITY_3_LOW, IncidentCategory.MEDICAL_EMERGENCY, "DISPATCHED", null, null,
            Instant.now(), Instant.now()));

        String packets = body(broadcaster.handlePollingGet(sid));
        assertThat(packets).contains("42[\"responder:updated\"").contains("incident:location-updated")
            .contains("dispatch:assigned").contains("dispatch:status-changed");
        assertThat(broadcaster.handlePollingGet(notConnected).hasResult()).isFalse();
    }

    @Test
    void aWaitingPollIsAnsweredByTheNextEvent() {
        String sid = connect();
        DeferredResult<ResponseEntity<String>> waiting = broadcaster.handlePollingGet(sid);

        broadcaster.emit("incident:updated", Map.of("incidentId", "inc"));

        assertThat(body(waiting)).startsWith("42[\"incident:updated\"");
    }

    @Test
    void unknownSessionsAreRejected() {
        assertThat(body(broadcaster.handlePollingGet("nope"))).contains("Session ID unknown");
        assertThat(broadcaster.handlePollingPost(null, "40").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(broadcaster.handlePollingPost(" ", "40").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(broadcaster.handlePollingPost("nope", "40").getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(body(broadcaster.handlePollingGet(" "))).startsWith("0{\"sid\"");
    }

    @Test
    void pingsPongsAndEmptyBodiesAreHandled() {
        String sid = connect();

        broadcaster.handlePollingPost(sid, "2" + RS + "  " + RS + "3" + RS + "99");
        assertThat(body(broadcaster.handlePollingGet(sid))).isEqualTo("3");
        assertThat(broadcaster.handlePollingPost(sid, null).getBody()).isEqualTo("ok");
        assertThat(broadcaster.handlePollingPost(sid, "").getBody()).isEqualTo("ok");
    }

    @Test
    void aNewPollSupersedesTheWaitingOneAndTimeoutsSendAPing() throws Exception {
        String sid = connect();
        DeferredResult<ResponseEntity<String>> first = broadcaster.handlePollingGet(sid);
        DeferredResult<ResponseEntity<String>> second = broadcaster.handlePollingGet(sid);
        assertThat(body(first)).isEqualTo("6");

        DeferredResultTimeouts.expire(first);
        assertThat(body(first)).isEqualTo("6");

        DeferredResultTimeouts.expire(second);
        assertThat(body(second)).isEqualTo("2");
    }

    @Test
    void disconnectingReleasesThePollAndForgetsTheSession() {
        String sid = connect();
        DeferredResult<ResponseEntity<String>> poll = broadcaster.handlePollingGet(sid);

        broadcaster.handlePollingPost(sid, "41");
        assertThat(body(poll)).isEqualTo("1");
        assertThat(body(broadcaster.handlePollingGet(sid))).contains("Session ID unknown");

        String other = connect();
        broadcaster.handlePollingPost(other, "1");
        assertThat(body(broadcaster.handlePollingGet(other))).contains("Session ID unknown");
    }

    @Test
    void aQuietSessionGetsAPingAndAnExpiredOneIsForgotten() throws Exception {
        String sid = connect();
        setSessionField(sid, "lastPingSentAt", Instant.now().minusSeconds(60));
        broadcaster.broadcastResponderUpdated(unit());
        assertThat(body(broadcaster.handlePollingGet(sid))).startsWith("2" + RS + "42[");

        setSessionField(sid, "lastActiveAt", Instant.now().minusSeconds(600));
        assertThat(body(broadcaster.handlePollingGet(sid))).contains("Session ID unknown");
    }

    @Test
    void serializationFailuresAreLoggedNotThrown() throws Exception {
        ObjectMapper broken = mock(ObjectMapper.class);
        when(broken.writeValueAsString(any())).thenThrow(new JsonProcessingException("bad") {});

        new SocketIoRealtimeBroadcaster(broken).broadcastResponderUpdated(unit());
    }

    @SuppressWarnings("unchecked")
    private void setSessionField(String sid, String field, Object value) throws Exception {
        Field sessionsField = SocketIoRealtimeBroadcaster.class.getDeclaredField("sessions");
        sessionsField.setAccessible(true);
        Object session = ((Map<String, Object>) sessionsField.get(broadcaster)).get(sid);
        Field f = session.getClass().getDeclaredField(field);
        f.setAccessible(true);
        f.set(session, value);
    }
}
