package com.pizzaco.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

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
import java.time.Instant;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class IdentityVerificationServiceTest {

    private static final String CUSTOMER = "customer1";
    private static final String EMAIL = "customer1@example.test";
    private static final String SESSION = "vs_test_session";

    private IdentityVerificationProvider provider;
    private IdentityVerificationRepository repository;
    private IdentityEventPublisher publisher;
    private IdentityVerificationService service;

    @BeforeEach
    void setUp() {
        provider = mock(IdentityVerificationProvider.class);
        repository = mock(IdentityVerificationRepository.class);
        publisher = mock(IdentityEventPublisher.class);
        service = new IdentityVerificationService(provider, repository, publisher);
    }

    @Test
    void createsAFreshSessionForACustomerWhoHasNeverStartedOne() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.empty());
        when(provider.createSession(CUSTOMER, EMAIL))
            .thenReturn(new ProviderSession(SESSION, "ek_secret", VerificationStatus.REQUIRES_INPUT));

        SessionCreatedResponse response = service.startVerification(CUSTOMER, EMAIL);

        assertThat(response.id()).isEqualTo(SESSION);
        assertThat(response.ephemeralKeySecret()).isEqualTo("ek_secret");
        verify(repository).upsert(any(StoredVerification.class));
    }

    @Test
    void resumesALiveSessionRatherThanOpeningASecondOne() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.of(stored(VerificationStatus.REQUIRES_INPUT)));
        when(provider.resumeSession(SESSION))
            .thenReturn(new ProviderSession(SESSION, "ek_fresh", VerificationStatus.REQUIRES_INPUT));

        SessionCreatedResponse response = service.startVerification(CUSTOMER, EMAIL);

        assertThat(response.id()).isEqualTo(SESSION);
        assertThat(response.ephemeralKeySecret()).isEqualTo("ek_fresh");
        verify(provider, never()).createSession(anyString(), anyString());
    }

    @Test
    void startsAgainOnceASessionCanNoLongerBeSubmittedAgainst() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.of(stored(VerificationStatus.CANCELED)));
        when(provider.createSession(CUSTOMER, EMAIL))
            .thenReturn(new ProviderSession("vs_second", "ek_secret", VerificationStatus.REQUIRES_INPUT));

        assertThat(service.startVerification(CUSTOMER, EMAIL).id()).isEqualTo("vs_second");
        verify(provider, never()).resumeSession(anyString());
    }

    @Test
    void recordsAnOutcomeAndPublishesIt() {
        when(repository.findBySessionId(SESSION)).thenReturn(Optional.of(stored(VerificationStatus.PROCESSING)));

        service.processOutcome(new VerificationOutcome(SESSION, VerificationStatus.VERIFIED, null));

        ArgumentCaptor<IdentityVerificationCompletedEvent> event =
            ArgumentCaptor.forClass(IdentityVerificationCompletedEvent.class);
        verify(publisher).publishVerificationCompleted(event.capture());
        assertThat(event.getValue().customerId()).isEqualTo(CUSTOMER);
        assertThat(event.getValue().status()).isEqualTo(VerificationStatus.VERIFIED);
    }

    @Test
    void ignoresARepeatedWebhookForAnOutcomeAlreadyRecorded() {
        when(repository.findBySessionId(SESSION)).thenReturn(Optional.of(stored(VerificationStatus.VERIFIED)));

        service.processOutcome(new VerificationOutcome(SESSION, VerificationStatus.VERIFIED, null));

        verify(publisher, never()).publishVerificationCompleted(any());
    }

    @Test
    void publishesAFirstFailureEvenThoughTheStatusDoesNotMove() {
        // A session is born at REQUIRES_INPUT and a failed attempt leaves it there, so the only
        // thing marking the failure is the arrival of a code. Deduplicating on status alone would
        // swallow it, and no consumer would ever hear that the check did not pass.
        when(repository.findBySessionId(SESSION))
            .thenReturn(Optional.of(stored(VerificationStatus.REQUIRES_INPUT, null)));

        service.processOutcome(new VerificationOutcome(
            SESSION, VerificationStatus.REQUIRES_INPUT, "document_unverified_other"));

        ArgumentCaptor<IdentityVerificationCompletedEvent> event =
            ArgumentCaptor.forClass(IdentityVerificationCompletedEvent.class);
        verify(publisher).publishVerificationCompleted(event.capture());
        assertThat(event.getValue().status()).isEqualTo(VerificationStatus.REQUIRES_INPUT);
        assertThat(event.getValue().errorCode()).isEqualTo("document_unverified_other");
    }

    @Test
    void ignoresARepeatedFailureWebhookCarryingTheSameCode() {
        when(repository.findBySessionId(SESSION))
            .thenReturn(Optional.of(stored(VerificationStatus.REQUIRES_INPUT, "document_unverified_other")));

        service.processOutcome(new VerificationOutcome(
            SESSION, VerificationStatus.REQUIRES_INPUT, "document_unverified_other"));

        verify(publisher, never()).publishVerificationCompleted(any());
    }

    @Test
    void ignoresAnOutcomeForASessionItNeverCreated() {
        when(repository.findBySessionId("vs_elsewhere")).thenReturn(Optional.empty());

        service.processOutcome(new VerificationOutcome("vs_elsewhere", VerificationStatus.VERIFIED, null));

        verify(publisher, never()).publishVerificationCompleted(any());
    }

    @Test
    void catchesUpWithTheProviderWhenTheStoredStatusIsNotYetAnOutcome() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.of(stored(VerificationStatus.PROCESSING)));
        when(provider.fetchStatus(SESSION))
            .thenReturn(new VerificationOutcome(SESSION, VerificationStatus.VERIFIED, null));

        VerificationStatusResponse response = service.currentStatus(CUSTOMER);

        assertThat(response.status()).isEqualTo(VerificationStatus.VERIFIED);
        verify(publisher).publishVerificationCompleted(any());
    }

    /**
     * A session is created at REQUIRES_INPUT, which is also the status a failed attempt lands on.
     * That status is "an outcome" but it is not settled, so the provider still has to be asked —
     * otherwise a customer who finishes the sheet is told forever about the status their session
     * was born with.
     */
    @Test
    void keepsAskingTheProviderWhileASessionCanStillMove() {
        when(repository.findByCustomerId(CUSTOMER))
            .thenReturn(Optional.of(stored(VerificationStatus.REQUIRES_INPUT)));
        when(provider.fetchStatus(SESSION))
            .thenReturn(new VerificationOutcome(SESSION, VerificationStatus.VERIFIED, null));

        assertThat(service.currentStatus(CUSTOMER).status()).isEqualTo(VerificationStatus.VERIFIED);
        verify(publisher).publishVerificationCompleted(any());
    }

    @Test
    void doesNotChaseTheProviderOnceACheckHasBeenCancelled() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.of(stored(VerificationStatus.CANCELED)));

        assertThat(service.currentStatus(CUSTOMER).status()).isEqualTo(VerificationStatus.CANCELED);
        verify(provider, never()).fetchStatus(anyString());
    }

    /** A failure learned by polling has to be recorded, or the next look forgets the reason. */
    @Test
    void recordsAFailureCodeLearnedFromTheProvider() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.of(stored(VerificationStatus.PROCESSING)));
        when(provider.fetchStatus(SESSION)).thenReturn(
            new VerificationOutcome(SESSION, VerificationStatus.REQUIRES_INPUT, "document_unverified_other"));

        VerificationStatusResponse response = service.currentStatus(CUSTOMER);

        assertThat(response.status()).isEqualTo(VerificationStatus.REQUIRES_INPUT);
        assertThat(response.message()).contains("couldn't confirm");
        verify(repository).recordOutcome(eq(SESSION), eq(VerificationStatus.REQUIRES_INPUT),
            eq("document_unverified_other"), any());
    }

    /**
     * REQUIRES_INPUT with nothing recorded against it means the check is open and untried. Telling
     * such a customer their details could not be confirmed describes a failure that never happened.
     */
    @Test
    void doesNotClaimAFailureBeforeTheCustomerHasAttemptedAnything() {
        when(repository.findByCustomerId(CUSTOMER))
            .thenReturn(Optional.of(stored(VerificationStatus.REQUIRES_INPUT)));
        when(provider.fetchStatus(SESSION))
            .thenReturn(new VerificationOutcome(SESSION, VerificationStatus.REQUIRES_INPUT, null));

        String message = service.currentStatus(CUSTOMER).message().toLowerCase();

        assertThat(message).doesNotContain("couldn't").doesNotContain("again");
    }

    @Test
    void doesNotChaseTheProviderOnceTheCheckHasFinished() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.of(stored(VerificationStatus.VERIFIED)));

        assertThat(service.currentStatus(CUSTOMER).status()).isEqualTo(VerificationStatus.VERIFIED);
        verify(provider, never()).fetchStatus(anyString());
    }

    @Test
    void reportsAnUnstartedCheckForACustomerWithNoRow() {
        when(repository.findByCustomerId(CUSTOMER)).thenReturn(Optional.empty());

        assertThat(service.currentStatus(CUSTOMER).status()).isEqualTo(VerificationStatus.UNSTARTED);
    }

    /**
     * Covertness and privacy: the wording a customer sees must read as ordinary account wording and
     * must never name the provider or spell out which check went wrong.
     */
    @Test
    void customerFacingWordingNamesNeitherTheProviderNorTheFailureReason() {
        when(repository.findByCustomerId(CUSTOMER))
            .thenReturn(Optional.of(new StoredVerification(CUSTOMER, SESSION,
                VerificationStatus.REQUIRES_INPUT, "document_expired", Instant.now(), Instant.now())));
        when(provider.fetchStatus(SESSION)).thenReturn(
            new VerificationOutcome(SESSION, VerificationStatus.REQUIRES_INPUT, "document_expired"));

        String message = service.currentStatus(CUSTOMER).message().toLowerCase();

        assertThat(message)
            .doesNotContain("stripe")
            .doesNotContain("document")
            .doesNotContain("selfie")
            .doesNotContain("passport")
            .doesNotContain("expired");
    }

    private static StoredVerification stored(VerificationStatus status) {
        return stored(status, null);
    }

    private static StoredVerification stored(VerificationStatus status, String lastErrorCode) {
        Instant now = Instant.now();
        return new StoredVerification(CUSTOMER, SESSION, status, lastErrorCode, now, now);
    }
}
