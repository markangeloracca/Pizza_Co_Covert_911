package com.pizzaco.identity.provider;

/** An inbound webhook could not be proven to come from the provider, so it is not acted on. */
public class WebhookAuthenticationException extends RuntimeException {

    public WebhookAuthenticationException(String message) {
        super(message);
    }

    public WebhookAuthenticationException(String message, Throwable cause) {
        super(message, cause);
    }
}
