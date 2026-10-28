package com.pizzaco.orderservice.config;

import com.pizzaco.orderservice.messaging.EventRelayException;
import com.pizzaco.orderservice.service.DispatchTransitionException;
import com.pizzaco.orderservice.service.OrderService.IdempotencyConflictException;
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
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

@Hidden
@RestControllerAdvice(basePackages = "com.pizzaco.orderservice.controller")
public class PizzaStoreExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(PizzaStoreExceptionHandler.class);

    @ExceptionHandler(NoSuchElementException.class)
    public ResponseEntity<Map<String, Object>> handleNotFound(NoSuchElementException ex) {
        return buildNeutralError(HttpStatus.NOT_FOUND, ex.getMessage());
    }

    @ExceptionHandler(IdempotencyConflictException.class)
    public ResponseEntity<Map<String, Object>> handleIdempotencyConflict(IdempotencyConflictException ex) {
        return buildNeutralError(HttpStatus.UNPROCESSABLE_ENTITY, ex.getMessage());
    }

    @ExceptionHandler(DispatchTransitionException.class)
    public ResponseEntity<Map<String, Object>> handleTransition(DispatchTransitionException ex) {
        return buildNeutralError(HttpStatus.CONFLICT, ex.getMessage());
    }

    @ExceptionHandler(EventRelayException.class)
    public ResponseEntity<Map<String, Object>> handleRelayFailure(EventRelayException ex) {
        log.error("Event could not be relayed to Kafka", ex);
        return buildNeutralError(HttpStatus.SERVICE_UNAVAILABLE,
            "We couldn't send that update right now. Please try again.");
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<Map<String, Object>> handleMissingHeader(MissingRequestHeaderException ex) {
        return buildNeutralError(HttpStatus.UNAUTHORIZED, "Please sign in to your Pizza Co. account to continue.");
    }

    @ExceptionHandler(AsyncRequestNotUsableException.class)
    public void handleClosedStream(AsyncRequestNotUsableException ex) {
        // A responder's live stream closed while we were writing to it; nothing to send back.
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleBadRequest(IllegalArgumentException ex) {
        return buildNeutralError(HttpStatus.BAD_REQUEST, ex.getMessage());
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<Map<String, Object>> handleGenericError(Exception ex) {
        return buildNeutralError(
            HttpStatus.INTERNAL_SERVER_ERROR,
            "Our kitchen is experiencing high volume right now. Please try your order again shortly."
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
