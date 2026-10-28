package com.pizzaco.orderservice.messaging;

/** Kafka did not acknowledge an event, so the caller must not treat the action as done. */
public class EventRelayException extends RuntimeException {

    public EventRelayException(String message, Throwable cause) {
        super(message, cause);
    }
}
