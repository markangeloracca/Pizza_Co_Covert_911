package com.pizzaco.identity.provider;

import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;
import java.util.Optional;

/**
 * Proves an inbound webhook really came from the provider, and reads the outcome out of it.
 *
 * <p>Abstracted (OCP/LSP) in the same spirit as {@code SafePinVerifier}. This is the only thing
 * standing between the open webhook endpoint and our database, which is why it is an explicit,
 * swappable collaborator rather than a few lines inside a controller.
 */
public interface WebhookSignatureVerifier {

    /**
     * @param payload         the exact raw request body — any re-encoding breaks the signature
     * @param signatureHeader the provider's signature header
     * @return the outcome to act on, or empty for an authentic event we deliberately ignore
     * @throws WebhookAuthenticationException if the payload is not provably from the provider
     */
    Optional<VerificationOutcome> verifyAndRead(String payload, String signatureHeader);
}
