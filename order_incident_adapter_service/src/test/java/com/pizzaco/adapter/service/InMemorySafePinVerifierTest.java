package com.pizzaco.adapter.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.pizzaco.adapter.model.IncidentStatus;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

class InMemorySafePinVerifierTest {

    private final InMemorySafePinVerifier verifier = new InMemorySafePinVerifier();

    @Test
    void theGenuinePinCancels() {
        assertThat(verifier.evaluateCancelCode("customer2", " 1357 ")).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = {"  ", "9999", " 9999 ", "0000"})
    void anyOtherCodeIsTreatedAsDuress(String code) {
        assertThat(verifier.evaluateCancelCode("customer2", code)).isEqualTo(IncidentStatus.COERCION_DURESS_ESCALATION);
    }

    @Test
    void anUnknownOrMissingCallerCannotCancel() {
        assertThat(verifier.evaluateCancelCode(null, "1357")).isEqualTo(IncidentStatus.COERCION_DURESS_ESCALATION);
        assertThat(verifier.evaluateCancelCode("stranger", "1357")).isEqualTo(IncidentStatus.COERCION_DURESS_ESCALATION);
    }

    @Test
    void registeringAPinTrimsItAndReplacesTheOldOne() {
        verifier.registerUserSafePin("customer2", " 2468 ");

        assertThat(verifier.evaluateCancelCode("customer2", "2468")).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
        assertThat(verifier.evaluateCancelCode("customer2", "1357")).isEqualTo(IncidentStatus.COERCION_DURESS_ESCALATION);
    }

    @Test
    void incompleteRegistrationsAreIgnored() {
        verifier.registerUserSafePin(null, "1111");
        verifier.registerUserSafePin(" ", "1111");
        verifier.registerUserSafePin("customer3", null);
        verifier.registerUserSafePin("customer3", " ");

        assertThat(verifier.evaluateCancelCode("customer3", "7531")).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
    }
}
