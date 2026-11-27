package com.pizzaco.responder.messaging;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.pizzaco.responder.model.ResponderModels.ResponderDispatchView;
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

/** The Engine.IO long-polling protocol, driven directly without a servlet container. */
class ResponderSocketIoBroadcasterTest {

    private static final String RS = "\u001e";

    private final ObjectMapper json = new ObjectMapper().registerModule(new JavaTimeModule());
    private final ResponderSocketIoBroadcaster broadcaster = new ResponderSocketIoBroadcaster(json);

    private static ResponderDispatchView dispatch(String responderId) {
        return new ResponderDispatchView("e", "dispatches.assigned", null, "inc-1", "ord-1", responderId, null, null,
            null, List.of(), null, null, "DISPATCHED", List.of(), null, null);
    }

    @SuppressWarnings("unchecked")
    private static String body(DeferredResult<ResponseEntity<String>> result) {
        assertThat(result.hasResult()).isTrue();
        return ((ResponseEntity<String>) result.getResult()).getBody();
    }

    private String handshake(String responderId) {
        String open = body(broadcaster.handlePollingGet(responderId, null));
        Matcher m = Pattern.compile("\"sid\":\"([^\"]+)\"").matcher(open);
        assertThat(m.find()).isTrue();
        return m.group(1);
    }

    private String connect(String responderId) {
        String sid = handshake(responderId);
        broadcaster.handlePollingPost(responderId, sid, "40", () -> List.of(dispatch(responderId)));
        body(broadcaster.handlePollingGet(responderId, sid)); // drain ack + snapshot
        return sid;
    }

    @Test
    void handshakeConnectAndSnapshot() {
        String sid = handshake("r1");
        assertThat(body(broadcaster.handlePollingGet("r1", " "))).startsWith("0{\"sid\"");

        ResponseEntity<String> ok = broadcaster.handlePollingPost("r1", sid, "40", () -> List.of(dispatch("r1")));
        assertThat(ok.getBody()).isEqualTo("ok");

        String packets = body(broadcaster.handlePollingGet("r1", sid));
        assertThat(packets).startsWith("40{\"sid\":\"" + sid + "\"}" + RS + "42[\"snapshot\"");
        assertThat(packets).contains("\"incidentId\":\"inc-1\"");
    }

    @Test
    void unknownOrForeignSessionsAreRejected() {
        String sid = handshake("r1");

        assertThat(body(broadcaster.handlePollingGet("r1", "nope"))).contains("Session ID unknown");
        assertThat(body(broadcaster.handlePollingGet("r2", sid))).contains("Session ID unknown");
        assertThat(broadcaster.handlePollingPost("r1", null, "40", List::of).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(broadcaster.handlePollingPost("r1", "", "40", List::of).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
        assertThat(broadcaster.handlePollingPost("r2", sid, "40", List::of).getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void eventsReachOnlyTheConnectedDevicesOfThatResponder() {
        String sid = connect("r1");
        String otherSid = connect("r2");
        String notConnected = handshake("r1");

        DeferredResult<ResponseEntity<String>> waiting = broadcaster.handlePollingGet("r1", sid);
        assertThat(waiting.hasResult()).isFalse();

        broadcaster.dispatchAssigned(dispatch("r1"));
        assertThat(body(waiting)).startsWith("42[\"dispatch:assigned\"");

        broadcaster.dispatchUpdated(dispatch("r1"));
        broadcaster.dispatchRevoked(dispatch("r1"));
        String queued = body(broadcaster.handlePollingGet("r1", sid));
        assertThat(queued).contains("dispatch:updated").contains(RS + "42[\"dispatch:revoked\"");

        assertThat(broadcaster.handlePollingGet("r2", otherSid).hasResult()).isFalse();
        assertThat(broadcaster.handlePollingGet("r1", notConnected).hasResult()).isFalse();
    }

    @Test
    void pingsPongsAndBlankPacketsAreHandled() {
        String sid = connect("r1");

        broadcaster.handlePollingPost("r1", sid, "2" + RS + " " + RS + "3", List::of);
        assertThat(body(broadcaster.handlePollingGet("r1", sid))).isEqualTo("3");

        assertThat(broadcaster.handlePollingPost("r1", sid, null, List::of).getBody()).isEqualTo("ok");
        assertThat(broadcaster.handlePollingPost("r1", sid, "", List::of).getBody()).isEqualTo("ok");
        assertThat(broadcaster.handlePollingPost("r1", sid, "99", List::of).getBody()).isEqualTo("ok");
    }

    @Test
    void aNewPollSupersedesTheWaitingOne() {
        String sid = connect("r1");
        DeferredResult<ResponseEntity<String>> first = broadcaster.handlePollingGet("r1", sid);
        DeferredResult<ResponseEntity<String>> second = broadcaster.handlePollingGet("r1", sid);

        assertThat(body(first)).isEqualTo("6");
        assertThat(second.hasResult()).isFalse();
    }

    @Test
    void aTimedOutPollAnswersWithAPing() throws Exception {
        String sid = connect("r1");
        DeferredResult<ResponseEntity<String>> poll = broadcaster.handlePollingGet("r1", sid);

        DeferredResultTimeouts.expire(poll);

        assertThat(body(poll)).isEqualTo("2");
    }

    @Test
    void aTimeoutForAnAlreadyAnsweredPollDoesNothing() throws Exception {
        String sid = connect("r1");
        DeferredResult<ResponseEntity<String>> first = broadcaster.handlePollingGet("r1", sid);
        broadcaster.handlePollingGet("r1", sid); // supersedes `first` with "6"

        DeferredResultTimeouts.expire(first);

        assertThat(body(first)).isEqualTo("6");
    }

    @Test
    void disconnectingClosesTheSessionAndReleasesThePoll() {
        String sid = connect("r1");
        DeferredResult<ResponseEntity<String>> poll = broadcaster.handlePollingGet("r1", sid);

        broadcaster.handlePollingPost("r1", sid, "41", List::of);

        assertThat(body(poll)).isEqualTo("1");
        assertThat(body(broadcaster.handlePollingGet("r1", sid))).contains("Session ID unknown");

        String other = connect("r1");
        broadcaster.handlePollingPost("r1", other, "1", List::of);
        assertThat(body(broadcaster.handlePollingGet("r1", other))).contains("Session ID unknown");
    }

    @Test
    void aLongQuietSessionGetsAPingWithItsNextPacket() throws Exception {
        String sid = connect("r1");
        setSessionField(sid, "lastPingSentAt", Instant.now().minusSeconds(60));

        broadcaster.dispatchUpdated(dispatch("r1"));

        assertThat(body(broadcaster.handlePollingGet("r1", sid))).startsWith("2" + RS + "42[\"dispatch:updated\"");
    }

    @Test
    void expiredSessionsAreForgotten() throws Exception {
        String sid = connect("r1");
        setSessionField(sid, "lastActiveAt", Instant.now().minusSeconds(600));

        assertThat(body(broadcaster.handlePollingGet("r1", sid))).contains("Session ID unknown");
    }

    @Test
    void serializationFailuresAreLoggedNotThrown() throws Exception {
        ObjectMapper broken = mock(ObjectMapper.class);
        when(broken.writeValueAsString(any())).thenThrow(new JsonProcessingException("bad") {});
        ResponderSocketIoBroadcaster failing = new ResponderSocketIoBroadcaster(broken);
        String open = body(failing.handlePollingGet("r1", null));
        String sid = open.replaceAll(".*\"sid\":\"([^\"]+)\".*", "$1");

        failing.handlePollingPost("r1", sid, "40", List::of);
        failing.dispatchAssigned(dispatch("r1"));

        assertThat(body(failing.handlePollingGet("r1", sid))).isEqualTo("40{\"sid\":\"" + sid + "\"}");
    }

    @SuppressWarnings("unchecked")
    private void setSessionField(String sid, String field, Object value) throws Exception {
        Field sessionsField = ResponderSocketIoBroadcaster.class.getDeclaredField("sessions");
        sessionsField.setAccessible(true);
        Object session = ((Map<String, Object>) sessionsField.get(broadcaster)).get(sid);
        Field f = session.getClass().getDeclaredField(field);
        f.setAccessible(true);
        f.set(session, value);
    }
}
