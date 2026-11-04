package com.pizzaco.commandcenter.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.pizzaco.commandcenter.messaging.SocketIoRealtimeBroadcaster;
import com.pizzaco.commandcenter.model.DomainModels.ResponderUnit;
import com.pizzaco.commandcenter.model.ResponderState;
import java.time.Instant;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

class SocketIoControllerTest {

    private MockMvc mockMvc;
    private SocketIoRealtimeBroadcaster broadcaster;
    private ObjectMapper objectMapper;

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper().registerModule(new JavaTimeModule());
        broadcaster = new SocketIoRealtimeBroadcaster(objectMapper);
        SocketIoController controller = new SocketIoController(broadcaster);
        mockMvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    @Test
    void handshakeAndRealtimeBroadcastFlowWithTrailingSlash() throws Exception {
        // 1. Initial Engine.IO open poll (with trailing slash, as engine.io-client sends)
        MvcResult openResult = mockMvc.perform(get("/socket.io/")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("t", "P9xyz"))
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
        mockMvc.perform(post("/socket.io/")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid)
                .contentType(MediaType.TEXT_PLAIN)
                .content("40"))
            .andExpect(status().isOk());

        // 3. Client polls for Socket.IO CONNECT acknowledgement ("40{\"sid\":...}")
        MvcResult connectAckPoll = mockMvc.perform(get("/socket.io/")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid))
            .andExpect(request().asyncStarted())
            .andReturn();

        String connectAckBody = mockMvc.perform(asyncDispatch(connectAckPoll))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        assertThat(connectAckBody).startsWith("40{\"sid\":\"" + sid + "\"}");

        // 4. Client opens long-poll waiting for real-time events
        MvcResult eventPoll = mockMvc.perform(get("/socket.io/")
                .param("EIO", "4")
                .param("transport", "polling")
                .param("sid", sid))
            .andExpect(request().asyncStarted())
            .andReturn();

        // 5. Broadcast responder update while poll is waiting
        broadcaster.broadcastResponderUpdated(new ResponderUnit(
            "responder1",
            "UNIT-1",
            ResponderState.AVAILABLE,
            51.0447,
            -114.0719,
            null,
            Instant.now()
        ));

        String eventBody = mockMvc.perform(asyncDispatch(eventPoll))
            .andExpect(status().isOk())
            .andReturn()
            .getResponse()
            .getContentAsString();

        assertThat(eventBody).contains("42[\"responder:updated\"");
    }
}
