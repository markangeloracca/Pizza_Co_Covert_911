package com.pizzaco.adapter.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Contact;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI adapterServiceOpenAPI() {
        return new OpenAPI()
            .info(new Info()
                .title("Pizza Co. Covert Order-Incident Adapter API (order_incident_adapter_service)")
                .version("1.0.0")
                .description("Internal anti-corruption layer and covert incident decoder service. "
                    + "Consumes orders.placed, translates pizza menu items/sizes/crusts/add-ons/extras "
                    + "into emergency incident payloads per pizza_co_menu.md, and publishes to incidents.decoded.")
                .contact(new Contact()
                    .name("Pizza Co. Command & Control Engineering")
                    .email("adapter@pizzaco.local")));
    }
}
