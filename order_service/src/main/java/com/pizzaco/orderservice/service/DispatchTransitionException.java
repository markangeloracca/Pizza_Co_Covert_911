package com.pizzaco.orderservice.service;

/** A responder asked for a status change their dispatch can't make from where it is now (HTTP 409). */
public class DispatchTransitionException extends RuntimeException {

    public DispatchTransitionException(String message) {
        super(message);
    }
}
