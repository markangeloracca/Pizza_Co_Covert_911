package com.pizzaco.livelocation.config;

import com.pizzaco.livelocation.messaging.EventRelayException;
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

/**
 * Neutral pizza-delivery error responses for live_location_service, preserving the cover story per CLAUDE.md.
 */
@Hidden
@RestControllerAdvice(basePackages = "com.pizzaco.livelocation.controller")
public class LiveLocationExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(LiveLocationExceptionHandler.class);

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, Object>> handleNotFound(NoSuchElementException ex) {
        return buildNeutralError(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleBadRequest(IllegalArgumentException ex) {
        return buildNeutralError(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<Map<String, Object>> handleMissingHeader(MissingRequestHeaderException ex) {
        return buildNeutralError(HttpStatus.UNAUTHORIZED, "Please sign in to your Pizza Co. account to continue.");
    }

    @ExceptionHandler(EventRelayException.class)
    public ResponseEntity<Map<String, Object>> handleRelayFailure(EventRelayException ex) {
        log.error("Delivery location event could not be relayed to Kafka", ex);
        return buildNeutralError(
            HttpStatus.SERVICE_UNAVAILABLE,
            "We couldn't update your delivery pin right now. Please try again shortly."
        );
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleGenericError(Exception ex) {
        log.error("Unhandled live_location_service error", ex);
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
