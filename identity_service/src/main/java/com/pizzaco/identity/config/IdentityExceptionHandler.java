package com.pizzaco.identity.config;

import com.pizzaco.identity.messaging.EventRelayException;
import com.pizzaco.identity.provider.IdentityProviderException;
import com.pizzaco.identity.provider.WebhookAuthenticationException;
import io.swagger.v3.oas.annotations.Hidden;
import java.time.Instant;
import java.util.Map;
import java.util.NoSuchElementException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Error responses for the identity APIs, in the same neutral pizza-store wording as order_service. */
@Hidden
@RestControllerAdvice(basePackages = "com.pizzaco.identity.controller")
public class IdentityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(IdentityExceptionHandler.class);

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, Object>> handleNotFound(NoSuchElementException ex) {
        return buildNeutralError(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    /**
     * A webhook we cannot prove came from the provider. Nothing is logged but the fact of it: the
     * body is unauthenticated input and the signature header is not ours to retain.
     */
    @ExceptionHandler(WebhookAuthenticationException.class)
    public ResponseEntity<Map<String, Object>> handleUnauthenticatedWebhook(WebhookAuthenticationException ex) {
        log.warn("Refused an unauthenticated webhook: {}", ex.getMessage());
        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(Map.of(
            "status", HttpStatus.BAD_REQUEST.value(),
            "message", "Invalid request.",
            "timestamp", Instant.now().toString()
        ));
    }

    @ExceptionHandler(IdentityProviderException.class)
    public ResponseEntity<Map<String, Object>> handleProviderFailure(IdentityProviderException ex) {
        log.error("Identity provider call failed", ex);
        return buildNeutralError(HttpStatus.SERVICE_UNAVAILABLE,
            "We couldn't confirm your details right now. Please try again shortly.");
    }

    @ExceptionHandler(EventRelayException.class)
    public ResponseEntity<Map<String, Object>> handleRelayFailure(EventRelayException ex) {
        log.error("Event could not be relayed to Kafka", ex);
        return buildNeutralError(HttpStatus.SERVICE_UNAVAILABLE,
            "We couldn't save that just now. Please try again.");
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<Map<String, Object>> handleMissingHeader(MissingRequestHeaderException ex) {
        return buildNeutralError(HttpStatus.UNAUTHORIZED, "Please sign in to your Pizza Co. account to continue.");
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleBadRequest(IllegalArgumentException ex) {
        return buildNeutralError(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleGenericError(Exception ex) {
        log.error("Unhandled identity API error", ex);
        return buildNeutralError(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "Our kitchen is experiencing high volume right now. Please try again shortly."
        );
    }

    private ResponseEntity<Map<String, Object>> buildNeutralError(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of(
            "status", status.value(),
            "message", message,
            "timestamp", Instant.now().toString()
        ));
    }
}
