package com.pizzaco.identity.provider;

import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;
import java.util.Optional;

/**
 * The verifier used when no webhook secret is configured: it turns every webhook away.
 *
 * <p>Refusing is the only safe default. Without the secret there is no way to tell a real provider
 * callback from anyone on the network claiming to be one, and this endpoint writes verification
 * results — so an unauthenticated accept would let a stranger mark any account as verified. In that
 * mode the in-memory provider settles results by polling instead, so nothing is lost by refusing.
 */
public class RejectingWebhookSignatureVerifier implements WebhookSignatureVerifier {

    @Override
    public Optional<VerificationOutcome> verifyAndRead(String payload, String signatureHeader) {
        throw new WebhookAuthenticationException("No webhook secret is configured, so webhooks cannot be trusted");
    }
}
