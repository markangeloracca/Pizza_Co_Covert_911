package com.pizzaco.responder.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.pizzaco.responder.messaging.EventRelayException;
import com.pizzaco.responder.service.ArchiveAccessDeniedException;
import com.pizzaco.responder.service.DispatchTransitionException;
import io.swagger.v3.oas.models.OpenAPI;
import java.util.Map;
import java.util.NoSuchElementException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

class ResponderExceptionHandlerTest {

    private final ResponderExceptionHandler handler = new ResponderExceptionHandler();

    @Test
    void mapsEachFailureToAStatusAndNeutralMessage() {
        assertError(handler.handleNotFound(new NoSuchElementException("gone")), HttpStatus.NOT_FOUND, "gone");
        assertError(handler.handleTransition(new DispatchTransitionException("no skipping")), HttpStatus.CONFLICT,
            "no skipping");
        assertError(handler.handleArchiveAccessDenied(new ArchiveAccessDeniedException("wrong password")),
            HttpStatus.FORBIDDEN, "wrong password");
        assertError(handler.handleRelayFailure(new EventRelayException("down", new RuntimeException())),
            HttpStatus.SERVICE_UNAVAILABLE, "We couldn't send that update right now. Please try again.");
        assertError(handler.handleMissingHeader(mock(MissingRequestHeaderException.class)), HttpStatus.UNAUTHORIZED,
            "Please sign in to your Pizza Co. account to continue.");
        assertError(handler.handleBadRequest(new IllegalArgumentException("bad status")), HttpStatus.BAD_REQUEST,
            "bad status");
        assertError(handler.handleGenericError(new RuntimeException("boom")), HttpStatus.INTERNAL_SERVER_ERROR,
            "Our kitchen is experiencing high volume right now. Please try again shortly.");
    }

    @Test
    void aClosedLongPollIsSwallowed() {
        handler.handleClosedStream(new AsyncRequestNotUsableException("closed"));
    }

    @Test
    void openApiDescribesTheService() {
        OpenAPI api = new OpenApiConfig().responderServiceOpenAPI();
        assertThat(api.getInfo().getTitle()).isNotBlank();
    }

    private static void assertError(ResponseEntity<Map<String, Object>> response, HttpStatus status, String message) {
        assertThat(response.getStatusCode()).isEqualTo(status);
        assertThat(response.getBody()).containsEntry("status", status.value()).containsEntry("message", message);
    }
}
