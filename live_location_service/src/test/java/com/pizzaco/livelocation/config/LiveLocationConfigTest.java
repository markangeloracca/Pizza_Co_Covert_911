package com.pizzaco.livelocation.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.pizzaco.livelocation.messaging.EventRelayException;
import io.swagger.v3.oas.models.OpenAPI;
import java.util.Map;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingRequestHeaderException;

class LiveLocationConfigTest {

    private final LiveLocationExceptionHandler handler = new LiveLocationExceptionHandler();

    @Test
    void openApiDescribesTheServiceAndItsBearerScheme() {
        OpenAPI api = new OpenApiConfig().liveLocationServiceOpenAPI();

        assertThat(api.getInfo().getTitle()).contains("live_location_service");
        assertThat(api.getComponents().getSecuritySchemes()).containsKey("bearerAuth");
        assertThat(api.getSecurity()).hasSize(1);
    }

    @Test
    void notFoundKeepsTheNeutralMessage() {
        assertError(handler.handleNotFound(new NoSuchElementException("No delivery pin found for this order.")),
            HttpStatus.NOT_FOUND, "No delivery pin found for this order.");
    }

    @Test
    void badRequestKeepsTheNeutralMessage() {
        assertError(handler.handleBadRequest(new IllegalArgumentException("Unable to update delivery pin coordinates.")),
            HttpStatus.BAD_REQUEST, "Unable to update delivery pin coordinates.");
    }

    @Test
    void aMissingIdentityHeaderAsksTheCustomerToSignIn() {
        assertError(handler.handleMissingHeader(mock(MissingRequestHeaderException.class)),
            HttpStatus.UNAUTHORIZED, "Please sign in to your Pizza Co. account to continue.");
    }

    @Test
    void aKafkaFailureLooksLikeAnOrdinaryDeliveryError() {
        assertError(handler.handleRelayFailure(new EventRelayException("down", new RuntimeException())),
            HttpStatus.SERVICE_UNAVAILABLE, "We couldn't update your delivery pin right now. Please try again shortly.");
    }

    @Test
    void anythingElseLooksLikeABusyKitchen() {
        assertError(handler.handleGenericError(new RuntimeException("boom")),
            HttpStatus.INTERNAL_SERVER_ERROR, "Our kitchen is experiencing high volume right now. Please try again shortly.");
    }

    private static void assertError(ResponseEntity<Map<String, Object>> response, HttpStatus status, String message) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).containsEntry("status", status.value()).containsEntry("message", message)
            .containsKey("timestamp");
    }
}
