package com.pizzaco.identity.controller;

import com.pizzaco.identity.provider.WebhookSignatureVerifier;
import com.pizzaco.identity.service.VerificationOutcomeProcessor;
import io.swagger.v3.oas.annotations.Hidden;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Receives finished checks from the provider.
 *
 * <p>This is the one endpoint in the stack that is not reached through the gateway, and it is not a
 * shortcut: the provider calls in from the public internet and has no Keycloak token to present, so
 * a gateway that enforces one would reject it. The gateway's identity route therefore lists the two
 * customer paths explicitly and does not forward this one. What authenticates a request here is the
 * provider's signature over the exact bytes of the body — which is why the body is taken as a raw
 * String: parsing and re-encoding it first would change those bytes and break the signature.
 *
 * <p>Hidden from the API docs. It is not part of the customer API, and advertising its shape serves
 * only whoever might like to forge a call to it.
 *
 * <p>Locally, point the provider's CLI at it directly:
 * {@code stripe listen --forward-to localhost:8088/api/v1/identity/webhook}
 */
@Hidden
@RestController
@RequestMapping("/api/v1/identity")
public class IdentityWebhookController {

    private final WebhookSignatureVerifier verifier;
    private final VerificationOutcomeProcessor processor;

    public IdentityWebhookController(WebhookSignatureVerifier verifier, VerificationOutcomeProcessor processor) {
        this.verifier = verifier;
        this.processor = processor;
    }

    /**
     * Acknowledges an authentic event, acting on it when it carries an outcome.
     *
     * <p>A 200 is the right answer to an authentic event we chose to ignore as much as to one we
     * acted on: anything else makes the provider retry something that will never change. An
     * unverifiable signature is the only thing that gets a failure, and that comes back as a bare
     * "invalid request" from the exception handler, telling a caller nothing about why.
     */
    @PostMapping(value = "/webhook", consumes = MediaType.ALL_VALUE)
    public ResponseEntity<Map<String, Boolean>> receive(
        @RequestBody String payload,
        @RequestHeader(value = "Stripe-Signature", required = false) String signature
    ) {
        verifier.verifyAndRead(payload, signature).ifPresent(processor::processOutcome);
        return ResponseEntity.ok(Map.of("received", true));
    }
}
