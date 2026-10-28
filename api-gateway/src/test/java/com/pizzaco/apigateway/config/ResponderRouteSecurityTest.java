package com.pizzaco.apigateway.config;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import reactor.core.publisher.Mono;
import reactor.netty.DisposableServer;
import reactor.netty.http.server.HttpServer;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockJwt;

/**
 * Responder routes require a Keycloak token with ROLE_RESPONDER, and responder_service receives the
 * token's identity rather than whatever X-User-* headers the client sent.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
    properties = "eureka.client.enabled=false")
@AutoConfigureWebTestClient
class ResponderRouteSecurityTest {

    /** Stand-in for responder_service that echoes the identity headers it received. */
    private static final DisposableServer RESPONDER_SERVICE = HttpServer.create()
        .port(0)
        .route(routes -> routes.route(request -> true, (request, response) -> response.sendString(Mono.just(
            request.requestHeaders().get("X-User-Id") + "|" + request.requestHeaders().get("X-Responder-Callsign")))))
        .bindNow();

    @DynamicPropertySource
    static void routeToStub(DynamicPropertyRegistry registry) {
        registry.add("RESPONDER_SERVICE_URL", () -> "http://localhost:" + RESPONDER_SERVICE.port());
    }

    @AfterAll
    static void stopStub() {
        RESPONDER_SERVICE.disposeNow();
    }

    @Autowired
    private WebTestClient client;

    @Test
    void responderApisRejectRequestsWithoutAToken() {
        client.get().uri("/api/v1/responders/dispatches")
            .header("X-User-Id", "responder1")
            .exchange()
            .expectStatus().isUnauthorized()
            .expectBody().jsonPath("$.message").isEqualTo("Please sign in to your Pizza Co. account to continue.");
    }

    @Test
    void responderApisRejectAnInvalidToken() {
        client.get().uri("/api/v1/responders/dispatches")
            .header("Authorization", "Bearer not-a-real-token")
            .exchange()
            .expectStatus().isUnauthorized();
    }

    @Test
    void customersAndDispatchersCannotUseResponderApis() {
        client.mutate().apply(mockJwt().authorities(new SimpleGrantedAuthority("ROLE_CUSTOMER"))).build()
            .get().uri("/api/v1/responders/dispatches")
            .exchange()
            .expectStatus().isForbidden();
        client.mutate().apply(mockJwt().authorities(new SimpleGrantedAuthority("ROLE_DISPATCHER"))).build()
            .post().uri("/api/v1/responders/presence")
            .exchange()
            .expectStatus().isForbidden();
    }

    @Test
    void respondersReachResponderServiceWithTheirVerifiedIdentityNotASpoofedOne() {
        client.mutate()
            .apply(mockJwt()
                .jwt(jwt -> jwt.subject("36105bea-ca64-4311-b745-3bcce6e1a01f")
                    .claim("preferred_username", "responder1")
                    .claim("unit_callsign", "UNIT-101"))
                .authorities(new SimpleGrantedAuthority("ROLE_RESPONDER")))
            .build()
            .get().uri("/api/v1/responders/dispatches")
            .header("X-User-Id", "responder2")
            .header("X-Responder-Callsign", "EMS-202")
            .exchange()
            .expectStatus().isOk()
            .expectBody(String.class).isEqualTo("responder1|UNIT-101");
    }

    @Test
    void keycloakRealmRolesBecomeAuthorities() {
        Jwt jwt = Jwt.withTokenValue("t")
            .header("alg", "none")
            .claim("realm_access", Map.of("roles", List.of("ROLE_RESPONDER", "offline_access")))
            .build();
        assertThat(new SecurityConfig.KeycloakRealmRoleConverter().convert(jwt))
            .extracting(Object::toString)
            .containsExactlyInAnyOrder("ROLE_RESPONDER", "ROLE_offline_access");
    }
}
