package com.pizzaco.identity.provider;

import com.pizzaco.identity.model.IdentityModels.ProviderSession;
import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;
import com.stripe.StripeClient;
import com.stripe.exception.StripeException;
import com.stripe.model.EphemeralKey;
import com.stripe.model.identity.VerificationSession;
import com.stripe.param.EphemeralKeyCreateParams;
import com.stripe.param.identity.VerificationSessionCreateParams;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Stripe Identity behind {@link IdentityVerificationProvider}.
 *
 * <p>This class, and {@link StripeWebhookSignatureVerifier}, are the only two places in the service
 * that import {@code com.stripe}.
 *
 * <p>Two details come straight from Stripe's React Native integration guide and are not
 * interchangeable with the web flow:
 *
 * <ul>
 *   <li>the mobile SDK is driven by a session id plus an <em>ephemeral key secret</em>, not by the
 *       session's {@code client_secret} — that one belongs to the browser modal
 *   <li>the ephemeral key must be minted against the API version the SDK expects, which is why the
 *       version is passed explicitly rather than left to the client default
 * </ul>
 *
 * <p>The session is created as a document check with a matching selfie. The ID-number check is
 * deliberately not requested: Stripe only supports it in the US, and we operate in Canada.
 */
public class StripeIdentityVerificationProvider implements IdentityVerificationProvider {

    private static final Logger log = LoggerFactory.getLogger(StripeIdentityVerificationProvider.class);

    /** Our customer reference, attached to the session so an outcome can be traced back. */
    private static final String CUSTOMER_METADATA_KEY = "user_id";

    private final StripeClient stripe;
    private final String apiVersion;
    private final boolean requireMatchingSelfie;

    public StripeIdentityVerificationProvider(StripeClient stripe, String apiVersion, boolean requireMatchingSelfie) {
        this.stripe = stripe;
        this.apiVersion = apiVersion;
        this.requireMatchingSelfie = requireMatchingSelfie;
    }

    @Override
    public ProviderSession createSession(String customerId, String email) {
        VerificationSessionCreateParams.Builder params = VerificationSessionCreateParams.builder()
            .setType(VerificationSessionCreateParams.Type.DOCUMENT)
            .putMetadata(CUSTOMER_METADATA_KEY, customerId)
            .setOptions(VerificationSessionCreateParams.Options.builder()
                .setDocument(VerificationSessionCreateParams.Options.Document.builder()
                    .setRequireMatchingSelfie(requireMatchingSelfie)
                    .build())
                .build());
        if (email != null && !email.isBlank()) {
            params.setProvidedDetails(VerificationSessionCreateParams.ProvidedDetails.builder()
                .setEmail(email)
                .build());
        }
        try {
            VerificationSession session = stripe.v1().identity().verificationSessions().create(params.build());
            log.info("Created verification session {} status={}", reference(session.getId()), session.getStatus());
            return handoff(session);
        } catch (StripeException ex) {
            throw new IdentityProviderException("Could not create a verification session", ex);
        }
    }

    @Override
    public ProviderSession resumeSession(String sessionId) {
        try {
            VerificationSession session = stripe.v1().identity().verificationSessions().retrieve(sessionId);
            log.info("Resuming verification session {} status={}", reference(sessionId), session.getStatus());
            return handoff(session);
        } catch (StripeException ex) {
            throw new IdentityProviderException("Could not resume verification session " + reference(sessionId), ex);
        }
    }

    @Override
    public VerificationOutcome fetchStatus(String sessionId) {
        try {
            VerificationSession session = stripe.v1().identity().verificationSessions().retrieve(sessionId);
            return new VerificationOutcome(
                sessionId,
                StripeVerificationStatuses.from(session.getStatus()),
                lastErrorCode(session)
            );
        } catch (StripeException ex) {
            throw new IdentityProviderException("Could not read verification session " + reference(sessionId), ex);
        }
    }

    /**
     * Stripe's code for why the last attempt did not pass, or null if none has failed.
     *
     * <p>Only the code is read. The accompanying reason is prose written for a developer, and
     * neither it nor the code is ever shown to a customer: it would tell them which part of the
     * check to work around next time.
     */
    private static String lastErrorCode(VerificationSession session) {
        VerificationSession.LastError error = session.getLastError();
        return error == null ? null : error.getCode();
    }

    /**
     * Pairs a session with a freshly minted ephemeral key — the only shape the mobile SDK accepts.
     *
     * <p>Each call mints a new key on purpose: the secret is single-use and expires after an hour,
     * so there is nothing to gain by holding one and real harm in storing it.
     */
    private ProviderSession handoff(VerificationSession session) throws StripeException {
        EphemeralKey key = stripe.v1().ephemeralKeys().create(EphemeralKeyCreateParams.builder()
            .setVerificationSession(session.getId())
            .setStripeVersion(apiVersion)
            .build());
        return new ProviderSession(
            session.getId(),
            key.getSecret(),
            StripeVerificationStatuses.from(session.getStatus())
        );
    }

    /** Session ids are not secret, but there is no reason to spell one out in full in a log line. */
    private static String reference(String sessionId) {
        if (sessionId == null || sessionId.length() <= 11) return "vs_…";
        return sessionId.substring(0, 11) + "…";
    }
}
