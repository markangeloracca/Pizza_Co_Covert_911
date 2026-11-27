package com.pizzaco.adapter.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.service.IncidentDecoder;
import java.util.Map;
import org.junit.jupiter.api.Test;

class AdapterControllerTest {

    private final IncidentDecoder decoder = mock(IncidentDecoder.class);
    private final AdapterController controller = new AdapterController(decoder);

    @Test
    void returnsTheDecoderCodebook() {
        Map<String, Object> book = Map.of("duressCode", "9999");
        when(decoder.getCodebook()).thenReturn(book);

        assertThat(controller.getCodebook()).isSameAs(book);
    }

    @Test
    void previewsADecodeWithoutPublishing() {
        OrderPlacedEvent order = mock(OrderPlacedEvent.class);
        IncidentDecodedEvent decoded = mock(IncidentDecodedEvent.class);
        when(decoder.decode(order)).thenReturn(decoded);

        assertThat(controller.decodePreview(order)).isSameAs(decoded);
    }
}
