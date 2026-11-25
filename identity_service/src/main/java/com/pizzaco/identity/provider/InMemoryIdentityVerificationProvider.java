package com.pizzaco.identity.provider;

import com.pizzaco.identity.model.IdentityModels.ProviderSession;
import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;
import com.pizzaco.identity.model.VerificationStatus;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Stand-in provider for running the stack without provider credentials, in the same spirit as
 * {@code InMemorySafePinVerifier}.
 *
 * <p>It hands out a session whose secret is obviously fake, and reports the check as passed the
 * first time anyone asks. That is enough for the rest of the stack — the endpoint, the database
 * row, the Kafka event — to be exercised end to end, while making it impossible to mistake a demo
 * run for a real verification.
 *
 * <p>No webhook ever arrives in this mode, which is why {@link #fetchStatus} is what settles the
 * result rather than an inbound event.
 */
public class InMemoryIdentityVerificationProvider implements IdentityVerificationProvider {

    private static final Logger log = LoggerFactory.getLogger(InMemoryIdentityVerificationProvider.class);

    /** Unmistakably not a real secret, so it can never be confused for one in a log or a bug report. */
    private static final String DEMO_SECRET = "demo-not-a-real-ephemeral-key";

    private final Map<String, VerificationStatus> sessions = new ConcurrentHashMap<>();

    @Override
    public ProviderSession createSession(String customerId, String email) {
        String sessionId = "vs_demo_" + UUID.randomUUID().toString().replace("-", "");
        sessions.put(sessionId, VerificationStatus.REQUIRES_INPUT);
        log.warn("No provider credentials configured — issuing a demo verification session");
        return new ProviderSession(sessionId, DEMO_SECRET, VerificationStatus.REQUIRES_INPUT);
    }

    @Override
    public ProviderSession resumeSession(String sessionId) {
        VerificationStatus status = sessions.getOrDefault(sessionId, VerificationStatus.REQUIRES_INPUT);
        return new ProviderSession(sessionId, DEMO_SECRET, status);
    }

    @Override
    public VerificationOutcome fetchStatus(String sessionId) {
        sessions.put(sessionId, VerificationStatus.VERIFIED);
        // A demo check always passes, so there is never a failure code to report.
        return new VerificationOutcome(sessionId, VerificationStatus.VERIFIED, null);
    }
}
