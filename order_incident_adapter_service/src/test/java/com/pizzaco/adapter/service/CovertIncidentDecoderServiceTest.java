package com.pizzaco.adapter.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.pizzaco.adapter.model.IncidentCategory;
import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.IncidentStatus;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.model.PriorityLevel;
import com.pizzaco.adapter.model.SuspectStatus;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class CovertIncidentDecoderServiceTest {

    private CovertIncidentDecoderService decoderService;

    @BeforeEach
    void setUp() {
        decoderService = new CovertIncidentDecoderService();
    }

    @Test
    void decodesAllFourMenuPizzasSizesAndCrustsCorrectly() {
        // 1. CHEESE_CLASSIC + PERSONAL + THIN
        IncidentDecodedEvent medical = decoderService.decode(sampleOrder(
            "ORDER_PLACED", "CHEESE_CLASSIC", "PERSONAL", "THIN", List.of(), List.of(), List.of(), null
        ));
        assertThat(medical.incidentCategory()).isEqualTo(IncidentCategory.MEDICAL_EMERGENCY);
        assertThat(medical.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
        assertThat(medical.suspectStatus()).isEqualTo(SuspectStatus.SUSPECT_FLED_SCENE);
        assertThat(medical.incidentStatus()).isEqualTo(IncidentStatus.NEW_REPORT);

        // 2. PEPPERONI_FEAST + MEDIUM + REGULAR
        IncidentDecodedEvent domestic = decoderService.decode(sampleOrder(
            "ORDER_PLACED", "PEPPERONI_FEAST", "MEDIUM", "REGULAR", List.of(), List.of(), List.of(), null
        ));
        assertThat(domestic.incidentCategory()).isEqualTo(IncidentCategory.DOMESTIC_DISTURBANCE);
        assertThat(domestic.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_2_URGENT);
        assertThat(domestic.suspectStatus()).isEqualTo(SuspectStatus.SUSPECT_ON_SCENE_UNARMED);

        // 3. SUPREME_SPECIAL + LARGE + STUFFED
        IncidentDecodedEvent assault = decoderService.decode(sampleOrder(
            "ORDER_PLACED", "SUPREME_SPECIAL", "LARGE", "STUFFED", List.of(), List.of(), List.of(), null
        ));
        assertThat(assault.incidentCategory()).isEqualTo(IncidentCategory.VIOLENT_ASSAULT);
        assertThat(assault.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(assault.suspectStatus()).isEqualTo(SuspectStatus.SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER);

        // 4. VEGGIE_DELIGHT
        IncidentDecodedEvent stalking = decoderService.decode(sampleOrder(
            "ORDER_PLACED", "VEGGIE_DELIGHT", "LARGE", "REGULAR", List.of(), List.of(), List.of(), null
        ));
        assertThat(stalking.incidentCategory()).isEqualTo(IncidentCategory.UNLAWFUL_CONFINEMENT_OR_STALKING);
    }

    @Test
    void decodesAllOrderAddOnsAndItemAddOnsAndExtrasIntoTacticalFlags() {
        IncidentDecodedEvent decoded = decoderService.decode(sampleOrder(
            "ORDER_PLACED",
            "SUPREME_SPECIAL",
            "LARGE",
            "STUFFED",
            List.of("VEGGIES"),
            List.of("KETCHUP"),
            List.of("DIP_CREAMY_GARLIC", "DIP_RANCH", "BEV_SPRITE_2L", "BEV_COKE_2L", "EXTRA_NAPKINS"),
            null
        ));

        assertThat(decoded.tacticalFlags()).containsExactly(
            "INDICATOR_NOT_MOVING",
            "INDICATOR_BLEEDING",
            "SILENT_APPROACH_NO_SIRENS",
            "PARAMEDIC_CODE_BLUE",
            "STAGE_EMS_NEARBY",
            "MULTIPLE_VICTIMS",
            "CHILDREN_PRESENT_IN_RESIDENCE"
        );
        assertThat(decoded.unrecognized()).isEmpty();
        assertThat(decoded.fullAddress()).isEqualTo("123 Example St NW, Apt 304 (Buzz 304)");
    }

    @Test
    void handlesUnrecognizedMenuItemsWithFailSafeDefaultsAndPopulatesUnrecognizedList() {
        IncidentDecodedEvent decoded = decoderService.decode(sampleOrder(
            "ORDER_PLACED",
            "HAWAIIAN_LUAU",
            "FAMILY_XL",
            "GLUTEN_FREE",
            List.of(),
            List.of(),
            List.of("CHILI_FLAKES"),
            null
        ));

        assertThat(decoded.incidentCategory()).isEqualTo(IncidentCategory.UNCLASSIFIED_SILENT_ALARM);
        assertThat(decoded.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(decoded.suspectStatus()).isEqualTo(SuspectStatus.UNKNOWN);
        assertThat(decoded.unrecognized()).containsExactly(
            "HAWAIIAN_LUAU", "FAMILY_XL", "GLUTEN_FREE", "CHILI_FLAKES"
        );
    }

    @Test
    void escalatesDuressCancelCode9999ToCriticalPriorityAndCoercionStatus() {
        IncidentDecodedEvent duressDecoded = decoderService.decode(sampleOrder(
            "ORDER_CANCEL_REQUESTED",
            "CHEESE_CLASSIC",
            "PERSONAL",
            "THIN",
            List.of(),
            List.of(),
            List.of(),
            "9999"
        ));

        assertThat(duressDecoded.incidentStatus()).isEqualTo(IncidentStatus.COERCION_DURESS_ESCALATION);
        assertThat(duressDecoded.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
    }

    @Test
    void marksVerifiedSafePinAsCancellationRequested() {
        IncidentDecodedEvent safeCancel = decoderService.decode(sampleOrder(
            "ORDER_CANCEL_REQUESTED",
            "CHEESE_CLASSIC",
            "PERSONAL",
            "THIN",
            List.of(),
            List.of(),
            List.of(),
            "2486" // registered safe PIN for customer1
        ));

        assertThat(safeCancel.incidentStatus()).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
        assertThat(safeCancel.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
    }

    private OrderPlacedEvent sampleOrder(
        String eventType,
        String menuItemId,
        String size,
        String crust,
        List<String> itemAddOns,
        List<String> itemExtras,
        List<String> orderAddOns,
        String cancelCode
    ) {
        return new OrderPlacedEvent(
            "11111111-1111-1111-1111-111111111111",
            eventType,
            Instant.parse("2026-10-27T00:00:00Z"),
            "22222222-2222-2222-2222-222222222222",
            "DELIVERY",
            new OrderPlacedEvent.UserPayload(
                "customer1",
                "Alice Mercer",
                "alice.mercer@example.com",
                "+14035550101",
                "101 Maple Ave NW, Calgary, AB",
                new OrderPlacedEvent.EmergencyContactPayload("Evelyn Mercer", "+14035550191", "Sister")
            ),
            new OrderPlacedEvent.LocationPayload(
                51.05342,
                -114.08419,
                4.5,
                Instant.parse("2026-10-27T00:00:00Z"),
                "123 Example St NW",
                "Apt 304",
                "Buzz 304"
            ),
            List.of(new OrderPlacedEvent.OrderItemPayload(menuItemId, 1, size, crust, itemAddOns, itemExtras)),
            orderAddOns,
            "Leave at door, please do not knock loudly.",
            cancelCode
        );
    }
}
