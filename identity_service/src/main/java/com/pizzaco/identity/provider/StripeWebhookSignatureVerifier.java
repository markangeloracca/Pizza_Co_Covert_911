package com.pizzaco.identity.provider;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;
import com.pizzaco.identity.model.VerificationStatus;
import com.stripe.exception.SignatureVerificationException;
import com.stripe.model.Event;
import com.stripe.net.Webhook;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Checks a Stripe webhook signature, then reads the outcome out of the event.
 *
 * <p>The session is read out of the event's raw JSON rather than through the SDK's typed
 * deserialiser on purpose. Stripe stamps each event with the API version of the account that
 * generated it, which will not always be the version this build of the SDK was generated against;
 * typed deserialisation can fail outright on that mismatch, whereas the three fields we actually
 * want — id, status, and the failure code — have been stable throughout. The signature check is
 * untouched by this: it runs first, against the exact bytes we were sent.
 */
public class StripeWebhookSignatureVerifier implements WebhookSignatureVerifier {

    private static final Logger log = LoggerFactory.getLogger(StripeWebhookSignatureVerifier.class);

    /**
     * Session events we act on. Stripe also emits {@code created}, {@code processing},
     * {@code canceled} and {@code redacted}; those are authentic but carry no news for us, so they
     * are acknowledged and dropped.
     */
    private static final Set<String> HANDLED_EVENTS = Set.of(
        "identity.verification_session.verified",
        "identity.verification_session.requires_input"
    );

    private final String endpointSecret;
    private final ObjectMapper objectMapper;

    public StripeWebhookSignatureVerifier(String endpointSecret, ObjectMapper objectMapper) {
        this.endpointSecret = endpointSecret;
        this.objectMapper = objectMapper;
    }

    @Override
    public Optional<VerificationOutcome> verifyAndRead(String payload, String signatureHeader) {
        if (signatureHeader == null || signatureHeader.isBlank()) {
            throw new WebhookAuthenticationException("Webhook arrived with no signature");
        }
        Event event;
        try {
            event = Webhook.constructEvent(payload, signatureHeader, endpointSecret);
        } catch (SignatureVerificationException ex) {
            throw new WebhookAuthenticationException("Webhook signature did not verify", ex);
        }
        if (!HANDLED_EVENTS.contains(event.getType())) {
            log.debug("Ignoring authentic but uninteresting event type {}", event.getType());
            return Optional.empty();
        }
        return readOutcome(event);
    }

    private Optional<VerificationOutcome> readOutcome(Event event) {
        String rawSession = event.getDataObjectDeserializer().getRawJson();
        if (rawSession == null || rawSession.isBlank()) {
            log.warn("Event {} of type {} carried no session object", event.getId(), event.getType());
            return Optional.empty();
        }
        try {
            JsonNode session = objectMapper.readTree(rawSession);
            String sessionId = session.path("id").asText(null);
            if (sessionId == null || sessionId.isBlank()) {
                log.warn("Event {} carried a session with no id", event.getId());
                return Optional.empty();
            }
            VerificationStatus status = StripeVerificationStatuses.from(session.path("status").asText(null));
            String errorCode = session.path("last_error").path("code").asText(null);
            return Optional.of(new VerificationOutcome(sessionId, status, blankToNull(errorCode)));
        } catch (Exception ex) {
            // The signature already proved this came from Stripe, so a body we cannot read is a
            // shape change on their side, not an attack. Say so and drop it rather than retry.
            log.error("Could not read the session out of event {} of type {}", event.getId(), event.getType(), ex);
            return Optional.empty();
        }
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }
}
