package com.pizzaco.adapter.controller;

import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.service.IncidentDecoder;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/adapter")
@Tag(name = "Covert Incident Decoder", description = "Internal diagnostic and codebook endpoints for order_incident_adapter_service")
public class AdapterController {

    private final IncidentDecoder incidentDecoder;

    public AdapterController(IncidentDecoder incidentDecoder) {
        this.incidentDecoder = incidentDecoder;
    }

    @GetMapping("/codebook")
    @Operation(
        summary = "Get active covert menu codebook mappings",
        description = "Returns the active pizza, size, crust, add-on, extra, and duress code mappings defined in pizza_co_menu.md."
    )
    public Map<String, Object> getCodebook() {
        return incidentDecoder.getCodebook();
    }

    @PostMapping("/decode-preview")
    @Operation(
        summary = "Preview decoding a covert OrderPlacedEvent payload",
        description = "Decodes an OrderPlacedEvent payload into an IncidentDecodedEvent using IncidentDecoder without publishing to Kafka."
    )
    public IncidentDecodedEvent decodePreview(@RequestBody OrderPlacedEvent orderEvent) {
        return incidentDecoder.decode(orderEvent);
    }
}
