package com.pizzaco.apigateway.config;

import java.util.Map;

import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/**
 * Forwards the gateway-verified identity to downstream services as X-User-* headers, replacing anything
 * the client sent, per keycloak_api_gateway_implementation_plan.md.
 */
@Configuration
public class JwtIdentityHeaderFilter {

    /**
     * Downstream header name -> Keycloak claim. X-User-Id is the username (e.g. {@code responder1}), the
     * readable id the rest of the platform keys users by; see {@link #userId(Jwt)}.
     */
    static final Map<String, String> IDENTITY_HEADERS = Map.of(
        "X-User-Id", "preferred_username",
        "X-User-Name", "name",
        "X-User-Email", "email",
        "X-User-Phone", "customer_phone",
        "X-User-Address", "delivery_default_address",
        "X-Alt-Contact-Name", "alt_contact_name",
        "X-Alt-Contact-Phone", "alt_contact_phone",
        "X-Alt-Contact-Relationship", "alt_contact_relationship",
        "X-Responder-Callsign", "unit_callsign"
    );

    @Bean
    public GlobalFilter relayVerifiedJwtClaimsFilter() {
        return (exchange, chain) -> exchange.getPrincipal()
            .filter(JwtAuthenticationToken.class::isInstance)
            .cast(JwtAuthenticationToken.class)
            .map(JwtAuthenticationToken::getToken)
            .map(jwt -> exchange.mutate().request(withIdentityHeaders(exchange.getRequest(), jwt)).build())
            .defaultIfEmpty(exchange)
            .flatMap(chain::filter);
    }

    static ServerHttpRequest withIdentityHeaders(ServerHttpRequest request, Jwt jwt) {
        return request.mutate()
            .headers(headers -> IDENTITY_HEADERS.forEach((header, claim) -> {
                // Prevent header spoofing from outside clients; only claims present in the token are forwarded
                headers.remove(header);
                String value = header.equals("X-User-Id") ? userId(jwt) : jwt.getClaimAsString(claim);
                if (value != null && !value.isBlank()) {
                    headers.set(header, value);
                }
            }))
            .build();
    }

    /** The Keycloak username, falling back to the token subject for tokens without one. */
    static String userId(Jwt jwt) {
        String username = jwt.getClaimAsString("preferred_username");
        return username != null && !username.isBlank() ? username : jwt.getSubject();
    }
}
