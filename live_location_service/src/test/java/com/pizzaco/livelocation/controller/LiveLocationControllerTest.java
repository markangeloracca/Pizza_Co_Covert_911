package com.pizzaco.livelocation.controller;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.pizzaco.livelocation.config.LiveLocationExceptionHandler;
import com.pizzaco.livelocation.messaging.CallerLocationEventPublisher;
import com.pizzaco.livelocation.messaging.EventRelayException;
import com.pizzaco.livelocation.repository.CallerLocationRepository;
import com.pizzaco.livelocation.service.LiveLocationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(LiveLocationController.class)
@Import({
    LiveLocationService.class,
    LiveLocationExceptionHandler.class
})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_EACH_TEST_METHOD)
class LiveLocationControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private CallerLocationEventPublisher eventPublisher;

    @MockitoBean
    private CallerLocationRepository locationRepository;

    @Test
    void acceptsValidLocationPingAndReturnsLatest() throws Exception {
        mockMvc.perform(
                post("/api/v1/locations/ping")
                    .header("X-User-Id", "customer2")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("""
                        {
                          "orderId": "ord-777",
                          "latitude": 51.0481,
                          "longitude": -114.0712,
                          "accuracy": 4.2,
                          "capturedAt": "2026-11-05T22:45:00Z"
                        }
                        """)
            )
            .andExpect(status().isAccepted())
            .andExpect(jsonPath("$.status").value("RECORDED"));

        mockMvc.perform(
                get("/api/v1/locations/orders/ord-777/latest")
                    .header("X-User-Id", "customer2")
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.userId").value("customer2"))
            .andExpect(jsonPath("$.orderId").value("ord-777"))
            .andExpect(jsonPath("$.coordinates.lat").value(51.0481))
            .andExpect(jsonPath("$.coordinates.lng").value(-114.0712));
    }

    @Test
    void returnsBadRequestOrServiceUnavailableWithNeutralWording() throws Exception {
        mockMvc.perform(
                post("/api/v1/locations/ping")
                    .header("X-User-Id", "customer2")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"orderId\":\"ord-777\",\"latitude\":120.0,\"longitude\":-114.0}")
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("Unable to update delivery pin coordinates."));

        doThrow(new EventRelayException("broker unreachable", null))
            .when(eventPublisher)
            .publishCallerLocationUpdated(any());

        mockMvc.perform(
                post("/api/v1/locations/ping")
                    .header("X-User-Id", "customer2")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content("{\"orderId\":\"ord-777\",\"latitude\":51.04,\"longitude\":-114.07}")
            )
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath("$.message").value(
                "We couldn't update your delivery pin right now. Please try again shortly."
            ));
    }
}
