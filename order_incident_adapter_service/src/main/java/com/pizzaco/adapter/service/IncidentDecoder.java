package com.pizzaco.adapter.service;

import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import java.util.Map;

/**
 * Abstraction for decoding covert pizza order events into emergency incidents (DIP / ISP).
 */
public interface IncidentDecoder {

    IncidentDecodedEvent decode(OrderPlacedEvent orderEvent);

    Map<String, Object> getCodebook();
}
