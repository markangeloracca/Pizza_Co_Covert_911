package com.pizzaco.identity.service;

import com.pizzaco.identity.messaging.IdentityEventPublisher;
import com.pizzaco.identity.model.IdentityModels.IdentityVerificationCompletedEvent;
import com.pizzaco.identity.model.IdentityModels.ProviderSession;
import com.pizzaco.identity.model.IdentityModels.SessionCreatedResponse;
import com.pizzaco.identity.model.IdentityModels.StoredVerification;
import com.pizzaco.identity.model.IdentityModels.VerificationOutcome;
import com.pizzaco.identity.model.IdentityModels.VerificationStatusResponse;
import com.pizzaco.identity.model.VerificationStatus;
import com.pizzaco.identity.provider.IdentityVerificationProvider;
import com.pizzaco.identity.repository.IdentityVerificationRepository;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

/**
 * The account-check workflow: start or resume a check, report where it stands, and record the
 * result when it lands.
 *
 * <p>It implements both inbound interfaces (SRP via composition rather than two half-services:
 * both sides act on the same row and the same publisher, so splitting them would mean splitting
 * that state too), and depends only on the three ports — provider, repository, publisher. It holds
 * no provider types at all.
 *
 * <p>All customer-facing wording lives here as ordinary account wording. Nothing in it tells a
 * customer which provider is being used, or anything about why a check failed beyond that it did.
 */
@Service
public class IdentityVerificationService implements IdentityVerificationOperations, VerificationOutcomeProcessor {

    private static final Logger log = LoggerFactory.getLogger(IdentityVerificationService.class);

    private final IdentityVerificationProvider provider;
    private final IdentityVerificationRepository repository;
    private final IdentityEventPublisher publisher;

    public IdentityVerificationService(
        IdentityVerificationProvider provider,
        IdentityVerificationRepository repository,
        IdentityEventPublisher publisher
    ) {
        this.provider = provider;
        this.repository = repository;
        this.publisher = publisher;
    }

    @Override
    public SessionCreatedResponse startVerification(String customerId, String email) {
        Optional<StoredVerification> existing = repository.findByCustomerId(customerId);
        Instant now = Instant.now();

        // Reuse a live session rather than opening a second one. The provider's own guidance: the
        // session is what tracks failed attempts, so a customer having another go should come back
        // to the same one.
        if (existing.isPresent() && existing.get().status().isResumable()) {
            StoredVerification stored = existing.get();
            ProviderSession resumed = provider.resumeSession(stored.sessionId());
            repository.upsert(new StoredVerification(
                customerId, resumed.sessionId(), resumed.status(),
                stored.lastErrorCode(), stored.createdAt(), now));
            return new SessionCreatedResponse(resumed.sessionId(), resumed.ephemeralKeySecret());
        }

        ProviderSession created = provider.createSession(customerId, email);
        repository.upsert(new StoredVerification(
            customerId, created.sessionId(), created.status(), null, now, now));
        return new SessionCreatedResponse(created.sessionId(), created.ephemeralKeySecret());
    }

    @Override
    public VerificationStatusResponse currentStatus(String customerId) {
        Optional<StoredVerification> stored = repository.findByCustomerId(customerId);
        if (stored.isEmpty()) {
            return describe(VerificationStatus.UNSTARTED, null);
        }
        StoredVerification verification = stored.get();

        // Our row can lag: a document check usually finishes while the customer is still on the
        // screen, and the webhook that tells us may arrive after they have asked. So while the
        // session can still move, ask the provider and keep what we learn.
        //
        // The test is deliberately "can this still change?" and not "is this an outcome?". A
        // session is created at REQUIRES_INPUT, which *is* an outcome status, so asking the latter
        // would skip the provider for the whole life of the check: the customer would finish the
        // sheet and we would keep reporting the status the session was born with until a webhook
        // happened to correct it. VERIFIED and CANCELED are the only states that cannot move.
        if (verification.status().isResumable()) {
            VerificationOutcome live = provider.fetchStatus(verification.sessionId());
            if (live.status() != verification.status() || differs(live.errorCode(), verification.lastErrorCode())) {
                repository.recordOutcome(verification.sessionId(), live.status(),
                    live.errorCode(), Timestamp.from(Instant.now()));
                publishIfOutcome(verification.customerId(), live.status(), live.errorCode());
                return describe(live.status(), live.errorCode());
            }
        }
        return describe(verification.status(), verification.lastErrorCode());
    }

    private static boolean differs(String a, String b) {
        return a == null ? b != null : !a.equals(b);
    }

    /**
     * {@inheritDoc}
     *
     * <p>What counts as "already recorded" is the status <em>and</em> the failure code, not the
     * status alone. A session is created at {@code REQUIRES_INPUT} and a failed attempt leaves it
     * there, so a first failure is a transition this row cannot see in its status — only the
     * arrival of a failure code marks it. Comparing status alone drops that event, and with it the
     * only notice a consumer gets that the check did not pass. Providers do not promise ordering
     * either: {@code processing} and {@code requires_input} land in the same second, and whichever
     * is handled second is the one at risk of looking like a repeat.
     *
     * <p>Genuine retries still cost nothing: the same status carrying the same code is ignored.
     */
    @Override
    public void processOutcome(VerificationOutcome outcome) {
        Optional<StoredVerification> stored = repository.findBySessionId(outcome.sessionId());
        if (stored.isEmpty()) {
            // A session this service never created — one opened from the provider's dashboard, for
            // instance. Authentic, but nothing here to attach it to.
            log.info("Outcome for an unknown verification session, nothing to update");
            return;
        }
        StoredVerification verification = stored.get();
        if (verification.status() == outcome.status()
            && !differs(outcome.errorCode(), verification.lastErrorCode())) {
            // Providers retry webhooks; a repeat of what we already recorded is not news.
            log.debug("Outcome already recorded for this session, skipping");
            return;
        }
        repository.recordOutcome(outcome.sessionId(), outcome.status(),
            outcome.errorCode(), Timestamp.from(Instant.now()));
        publishIfOutcome(verification.customerId(), outcome.status(), outcome.errorCode());
    }

    /** Publishes only finished checks: an interim status is not something a consumer can act on. */
    private void publishIfOutcome(String customerId, VerificationStatus status, String errorCode) {
        if (!status.isOutcome()) return;
        publisher.publishVerificationCompleted(new IdentityVerificationCompletedEvent(
            UUID.randomUUID().toString(), customerId, status, errorCode, Instant.now()));
    }

    /**
     * Ordinary account wording for each status.
     *
     * <p>A failed check says only that it did not go through. The provider's failure code is kept
     * for our own diagnostics and never shown: it would tell the customer exactly which part of the
     * check to work around next time.
     *
     * <p>{@code REQUIRES_INPUT} needs the failure code to be worded at all, because the provider
     * uses that one status for both a session nobody has attempted yet and one whose last attempt
     * failed. Telling a customer their details could not be confirmed before they have submitted
     * anything is simply wrong, so an absent failure code is read as "not attempted yet".
     *
     * @param lastErrorCode the recorded failure code, or null if no attempt has failed
     */
    private static VerificationStatusResponse describe(VerificationStatus status, String lastErrorCode) {
        String message = switch (status) {
            case UNSTARTED -> "We just need to confirm a few details on your account.";
            case REQUIRES_INPUT -> lastErrorCode == null
                ? "We just need to confirm a few details on your account."
                : "We couldn't confirm your details. Please try again.";
            case PROCESSING -> "We're confirming your details. This usually only takes a moment.";
            case VERIFIED -> "Your account is all set.";
            case CANCELED -> "That check was cancelled. You can start again whenever you like.";
        };
        return new VerificationStatusResponse(status, message);
    }
}
