package com.pizzaco.responder.controller;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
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
import com.pizzaco.responder.messaging.EventRelayException;
import com.pizzaco.responder.messaging.ResponderKafkaProducer;
import com.pizzaco.responder.messaging.ResponderNotificationHub;
import com.pizzaco.responder.model.ResponderModels.DispatchAssignedEvent;
import com.pizzaco.responder.repository.ResponderActivityLogRepository;
import com.pizzaco.responder.repository.ResponderDispatchRepository;
import com.pizzaco.responder.service.ResponderActivityLogger;
import com.pizzaco.responder.service.ResponderDispatchService;
@WebMvcTest(ResponderController.class)
@Import({
    ResponderDispatchService.class,
    ResponderNotificationHub.class,
    ResponderActivityLogger.class
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class ResponderControllerTest {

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

    @Test
    void liveStreamSendsASnapshotThenPushesNewDispatchesImmediately()
        throws Exception {

        MvcResult stream = mockMvc.perform(
                get("/api/v1/responders/stream")
                    .header("X-User-Id", "responder1")
            )
            .andExpect(request().asyncStarted())
            .andReturn();

        assertThat(stream.getResponse().getContentType())
            .startsWith(MediaType.TEXT_EVENT_STREAM_VALUE);

        assertThat(stream.getResponse().getContentAsString())
            .contains("event:snapshot")
            .contains("\"dispatches\":[]");

        dispatchService.recordAssignedDispatch(
            assignment("inc-9", "responder1")
        );

        dispatchService.recordAssignedDispatch(
            assignment("inc-10", "responder2")
        );

        String body = stream.getResponse().getContentAsString();

        assertThat(body)
            .contains("event:dispatch:assigned")
            .contains("\"incidentId\":\"inc-9\"")
            .contains("\"status\":\"DISPATCHED\"");

        assertThat(body).doesNotContain("inc-10");
    }

    @Test
    void statusEndpointsReturnClearErrors() throws Exception {

        dispatchService.recordAssignedDispatch(
            assignment("inc-9", "responder1")
        );

        mockMvc.perform(
                patch("/api/v1/responders/dispatches/inc-9/status")
                    .header("X-User-Id", "responder1")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"status\":\"EN_ROUTE\"}")
            )
            .andExpect(status().isConflict())
            .andExpect(
                jsonPath("$.message").value(
                    "This dispatch is DISPATCHED and can't be marked EN_ROUTE."
                )
            );

        mockMvc.perform(
                patch("/api/v1/responders/dispatches/inc-9/status")
                    .header("X-User-Id", "responder1")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"status\":\"PIZZA\"}")
            )
            .andExpect(status().isBadRequest());

        mockMvc.perform(
                post("/api/v1/responders/dispatches/inc-9/accept")
                    .header("X-User-Id", "responder2")
            )
            .andExpect(status().isNotFound());

        mockMvc.perform(
                get("/api/v1/responders/dispatches")
            )
            .andExpect(status().isUnauthorized());

        mockMvc.perform(
                post("/api/v1/responders/dispatches/inc-9/accept")
                    .header("X-User-Id", "responder1")
            )
            .andExpect(status().isOk())
            .andExpect(
                jsonPath("$.status").value("ACCEPTED")
            );

        mockMvc.perform(
                get("/api/v1/responders/dispatches")
                    .header("X-User-Id", "responder1")
            )
            .andExpect(
                jsonPath("$[0].status").value("ACCEPTED")
            )
            .andExpect(
                jsonPath("$[0].statusHistory[1].status")
                    .value("ACCEPTED")
            );
    }

    @Test
    void kafkaOutageIsReportedSoTheResponderCanRetry()
        throws Exception {

        dispatchService.recordAssignedDispatch(
            assignment("inc-9", "responder1")
        );

        doThrow(
            new EventRelayException("down", null)
        )
            .when(kafkaProducer)
            .publishDispatchStatusChanged(any());

        mockMvc.perform(
                post("/api/v1/responders/dispatches/inc-9/accept")
                    .header("X-User-Id", "responder1")
            )
            .andExpect(status().isServiceUnavailable());
    }

    private static DispatchAssignedEvent assignment(
        String incidentId,
        String responderId
    ) {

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
            Map.of(
                "lat", 51.0784,
                "lng", -114.1305
            ),
            Map.of(
                "name", "Jane Doe"
            )
        );
    }
}