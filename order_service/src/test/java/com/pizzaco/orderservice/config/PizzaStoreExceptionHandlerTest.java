package com.pizzaco.orderservice.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.pizzaco.orderservice.service.OrderService.IdempotencyConflictException;
import java.util.Map;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingRequestHeaderException;

/** Every error a customer can see reads like an ordinary pizza-store error. */
class PizzaStoreExceptionHandlerTest {

    private final PizzaStoreExceptionHandler handler = new PizzaStoreExceptionHandler();

    @Test
    void mapsEachFailureToANeutralResponse() {
        assertError(handler.handleNotFound(new NoSuchElementException("We couldn't find that pizza order in your history.")),
            HttpStatus.NOT_FOUND, "We couldn't find that pizza order in your history.");
        assertError(handler.handleIdempotencyConflict(new IdempotencyConflictException("cart changed")),
            HttpStatus.UNPROCESSABLE_ENTITY, "cart changed");
        assertError(handler.handleMissingHeader(mock(MissingRequestHeaderException.class)),
            HttpStatus.UNAUTHORIZED, "Please sign in to your Pizza Co. account to continue.");
        assertError(handler.handleBadRequest(new IllegalArgumentException("Please select at least one pizza item")),
            HttpStatus.BAD_REQUEST, "Please select at least one pizza item");
        assertError(handler.handleGenericError(new RuntimeException("db down")),
            HttpStatus.INTERNAL_SERVER_ERROR,
            "Our kitchen is experiencing high volume right now. Please try your order again shortly.");
    }

    private static void assertError(ResponseEntity<Map<String, Object>> response, HttpStatus status, String message) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).containsEntry("status", status.value()).containsEntry("message", message)
            .containsKey("timestamp");
    }
}
