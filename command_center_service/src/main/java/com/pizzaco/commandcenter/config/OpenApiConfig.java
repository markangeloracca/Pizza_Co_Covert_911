package com.pizzaco.commandcenter.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI commandCenterOpenAPI() {
        final String securitySchemeName = "bearerAuth";
        return new OpenAPI()
            .info(new Info()
                .title("Pizza Co. Command Center & Dispatch API (command_center_service)")
                .version("1.0.0")
                .description("Incident lifecycle, triage, Haversine nearest-responder matching, "
                    + "and dispatcher dashboard REST API.")
                .contact(new Contact()
                    .name("Pizza Co. Command Center Operations")
                    .email("dispatch@pizzaco.local")))
            .servers(List.of(
                new Server().url("http://localhost:8084").description("Direct Command Center Service (:8084)"),
                new Server().url("http://localhost:8080").description("Via API Gateway (:8080)")
            ))
            .addSecurityItem(new SecurityRequirement().addList(securitySchemeName))
            .components(new Components()
                .addSecuritySchemes(securitySchemeName, new SecurityScheme()
                    .name(securitySchemeName)
                    .type(SecurityScheme.Type.HTTP)
                    .scheme("bearer")
                    .bearerFormat("JWT")
                    .description("Keycloak OAuth2 / OIDC Bearer JWT token (ROLE_COMMAND_CENTER_USER)")));
    }
}
