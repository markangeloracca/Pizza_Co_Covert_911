package com.pizzaco.responder.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import com.pizzaco.responder.messaging.ResponderKafkaProducer;
import com.pizzaco.responder.messaging.ResponderSocketIoBroadcaster;
import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.repository.ResponderActivityLogRepository;
import com.pizzaco.responder.repository.ResponderDispatchRepository;
import com.pizzaco.responder.service.ResponderActivityLogger;
import com.pizzaco.responder.service.ResponderDispatchService;

/**
 * This class only exercises header-driven behaviour and the session-identity binding added on top
 * of command_center_service's SocketIoRealtimeBroadcaster pattern. A bad or expired Keycloak JWT
 * is rejected entirely by api-gateway before a request ever reaches responder_service — see
 * api-gateway's SecurityConfig, unmodified by this change — so there is nothing to test for that
 * here.
 */
@WebMvcTest(ResponderSocketIoController.class)
@Import({
    ResponderDispatchService.class,
    ResponderSocketIoBroadcaster.class,
    ResponderActivityLogger.class
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ResponderSocketIoControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ResponderDispatchService dispatchService;

    @MockitoBean
    private ResponderKafkaProducer kafkaProducer;

    @MockitoBean
    private ResponderDispatchRepository dispatchRepository;

    @MockitoBean
    private ResponderActivityLogRepository activityLogRepository;

    private static final String BASE = "/api/v1/responders/socket.io";

    @Test
    void handshakeConnectSnapshotAndScopedEventFlow() throws Exception {
        // 1. Initial Engine.IO open poll
        MvcResult openResult = mockMvc.perform(get(BASE)
                .header("X-User-Id", "responder1")
                .param("EIO", "4")
                .param("transport", "polling"))
            .andExpect(request().asyncStarted())
            .andReturn();

        String openBody = mockMvc.perform(asyncDispatch(openResult))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        assertThat(openBody).startsWith("0{\"sid\":\"");
        String sid = openBody.substring(openBody.indexOf("\"sid\":\"") + 7, openBody.indexOf("\",\"upgrades\""));
        assertThat(sid).isNotBlank();

        // 2. Client posts Socket.IO CONNECT ("40")
        mockMvc.perform(post(BASE)
                .header("X-User-Id", "responder1")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid)
                .contentType(MediaType.TEXT_PLAIN)
                .content("40"))
            .andExpect(status().isOk());

        // 3. Next poll receives both the CONNECT ack and this responder's snapshot
        MvcResult ackPoll = mockMvc.perform(get(BASE)
                .header("X-User-Id", "responder1")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid))
            .andExpect(request().asyncStarted())
            .andReturn();

        String ackBody = mockMvc.perform(asyncDispatch(ackPoll))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        assertThat(ackBody)
            .startsWith("40{\"sid\":\"" + sid + "\"}")
            .contains("42[\"snapshot\"")
            .contains("\"dispatches\":[]");

        // 4. Open the long-poll waiting for real-time events
        MvcResult eventPoll = mockMvc.perform(get(BASE)
                .header("X-User-Id", "responder1")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid))
            .andExpect(request().asyncStarted())
            .andReturn();

        // 5. Assign dispatches to this responder and a different one while the poll is parked
        dispatchService.recordAssignedDispatch(assignment("inc-9", "responder1"));
        dispatchService.recordAssignedDispatch(assignment("inc-10", "responder2"));

        String eventBody = mockMvc.perform(asyncDispatch(eventPoll))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        assertThat(eventBody)
            .contains("42[\"dispatch:assigned\"")
            .contains("\"incidentId\":\"inc-9\"");
        assertThat(eventBody).doesNotContain("inc-10");
    }

    @Test
    void missingUserIdHeaderIsRejected() throws Exception {
        mockMvc.perform(get(BASE).param("EIO", "4").param("transport", "polling"))
            .andExpect(status().isUnauthorized());

        mockMvc.perform(post(BASE)
                .param("EIO", "4")
                .param("transport", "polling")
                .contentType(MediaType.TEXT_PLAIN)
                .content("40"))
            .andExpect(status().isUnauthorized());
    }

    @Test
    void sidBoundToADifferentResponderIsRejected() throws Exception {
        MvcResult openResult = mockMvc.perform(get(BASE)
                .header("X-User-Id", "responder1")
                .param("EIO", "4")
                .param("transport", "polling"))
            .andExpect(request().asyncStarted())
            .andReturn();

        String openBody = mockMvc.perform(asyncDispatch(openResult))
            .andReturn()
            .getResponse()
            .getContentAsString();
        String sid = openBody.substring(openBody.indexOf("\"sid\":\"") + 7, openBody.indexOf("\",\"upgrades\""));

        MvcResult stolenPoll = mockMvc.perform(get(BASE)
                .header("X-User-Id", "responder2")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid))
            .andExpect(request().asyncStarted())
            .andReturn();

        mockMvc.perform(asyncDispatch(stolenPoll))
            .andExpect(status().isBadRequest())
            .andExpect(content().string(containsString("Session ID unknown")));

        mockMvc.perform(post(BASE)
                .header("X-User-Id", "responder2")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid)
                .contentType(MediaType.TEXT_PLAIN)
                .content("40"))
            .andExpect(status().isBadRequest());
    }

    private static DispatchAssignedEvent assignment(String incidentId, String responderId) {
        return new DispatchAssignedEvent(
            "evt-" + incidentId + responderId,
            "dispatches.assigned",
            Instant.now(),
            incidentId,
            "order-1",
            responderId,
            "PRIORITY_1_CRITICAL_IMMEDIATE",
            "VIOLENT_ASSAULT",
            "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
            List.of("INDICATOR_BLEEDING"),
            Map.of("lat", 51.0784, "lng", -114.1305),
            Map.of("name", "Jane Doe")
        );
    }
}
