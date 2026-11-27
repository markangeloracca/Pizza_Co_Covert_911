package com.pizzaco.adapter.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.pizzaco.adapter.model.IncidentCategory;
import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.IncidentStatus;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.model.OrderPlacedEvent.EmergencyContactPayload;
import com.pizzaco.adapter.model.OrderPlacedEvent.LocationPayload;
import com.pizzaco.adapter.model.OrderPlacedEvent.OrderItemPayload;
import com.pizzaco.adapter.model.OrderPlacedEvent.UserPayload;
import com.pizzaco.adapter.model.PriorityLevel;
import com.pizzaco.adapter.model.SuspectStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.NullAndEmptySource;
import org.junit.jupiter.params.provider.ValueSource;

/** Malformed, partial and unusual orders: every one must still become an incident. */
class CovertIncidentDecoderEdgeCaseTest {

    private final CovertIncidentDecoderService decoder = new CovertIncidentDecoderService();

    private static final UserPayload USER = new UserPayload("customer1", "Test Caller", "t@example.test", "555-0100",
        "1 Test St", new EmergencyContactPayload("Contact", "555-0101", "Sibling"));

    private static OrderPlacedEvent order(String eventType, UserPayload user, LocationPayload location,
                                          List<OrderItemPayload> items, List<String> addOns, String cancelCode) {
        return new OrderPlacedEvent("evt-1", eventType, Instant.now(), "ord-1", "DELIVERY", user, location,
            items, addOns, "notes", cancelCode);
    }

    private static OrderItemPayload item(String menu, String size, String crust) {
        return new OrderItemPayload(menu, 1, size, crust, null, null);
    }

    @Test
    void aNullOrderIsRejected() {
        assertThatThrownBy(() -> decoder.decode(null)).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void anOrderWithNoItemsIsAnUnclassifiedCriticalAlarm() {
        for (List<OrderItemPayload> items : Arrays.<List<OrderItemPayload>>asList(null, List.of())) {
            IncidentDecodedEvent e = decoder.decode(order(null, null, null, items, null, null));

            assertThat(e.incidentCategory()).isEqualTo(IncidentCategory.UNCLASSIFIED_SILENT_ALARM);
            assertThat(e.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
            assertThat(e.suspectStatus()).isEqualTo(SuspectStatus.UNKNOWN);
            assertThat(e.unrecognized()).containsExactly("MISSING_MENU_ITEM_ID");
            assertThat(e.incidentStatus()).isEqualTo(IncidentStatus.NEW_REPORT);
            assertThat(e.sourceEventType()).isEqualTo("ORDER_PLACED");
            assertThat(e.victimId()).isNull();
            assertThat(e.victimName()).isNull();
            assertThat(e.victimPhone()).isNull();
            assertThat(e.homeAddress()).isNull();
            assertThat(e.emergencyContact()).isNull();
            assertThat(e.coordinates()).isNull();
            assertThat(e.fullAddress()).isNull();
        }
    }

    @ParameterizedTest
    @NullAndEmptySource
    @ValueSource(strings = "  ")
    void aBlankPizzaSizeAndCrustFallBackToTheSafestReading(String blank) {
        IncidentDecodedEvent e = decoder.decode(order("ORDER_PLACED", USER, null,
            List.of(item(blank, blank, blank)), null, null));

        assertThat(e.incidentCategory()).isEqualTo(IncidentCategory.UNCLASSIFIED_SILENT_ALARM);
        assertThat(e.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(e.suspectStatus()).isEqualTo(SuspectStatus.UNKNOWN);
        assertThat(e.unrecognized()).containsExactly("MISSING_MENU_ITEM_ID");
    }

    @Test
    void unknownCodesAreKeptForTheOperatorAndCodesAreCaseInsensitive() {
        OrderItemPayload odd = new OrderItemPayload(" hawaiian ", 1, " family ", " deep_dish ",
            Arrays.asList("veggies", null, " ", "PINEAPPLE"), Arrays.asList(" ketchup ", "MUSTARD"));
        List<OrderItemPayload> items = new ArrayList<>();
        items.add(odd);
        items.add(null);
        IncidentDecodedEvent e = decoder.decode(order("order_placed", USER, null, items,
            List.of("dip_ranch", "BEV_ROOT_BEER"), null));

        assertThat(e.incidentCategory()).isEqualTo(IncidentCategory.UNCLASSIFIED_SILENT_ALARM);
        assertThat(e.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
        assertThat(e.suspectStatus()).isEqualTo(SuspectStatus.UNKNOWN);
        assertThat(e.tacticalFlags()).containsExactly(
            CovertIncidentDecoderService.FLAG_INDICATOR_NOT_MOVING,
            CovertIncidentDecoderService.FLAG_INDICATOR_BLEEDING,
            CovertIncidentDecoderService.FLAG_PARAMEDIC_CODE_BLUE);
        assertThat(e.unrecognized()).containsExactly("hawaiian", "family", "deep_dish", "PINEAPPLE", "MUSTARD", "BEV_ROOT_BEER");
    }

    @Test
    void aModifiedOrderIsASituationUpdate() {
        IncidentDecodedEvent e = decoder.decode(order(" Order_Modified ", USER, null,
            List.of(item("CHEESE_CLASSIC", "PERSONAL", "THIN")), null, null));

        assertThat(e.incidentStatus()).isEqualTo(IncidentStatus.SITUATION_UPDATE);
        assertThat(e.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
    }

    @Test
    void aCancelWithTheGenuinePinClosesTheIncidentWithoutEscalating() {
        IncidentDecodedEvent e = decoder.decode(order("ORDER_CANCEL_REQUESTED", USER, null,
            List.of(item("CHEESE_CLASSIC", "PERSONAL", "THIN")), null, " 2486 "));

        assertThat(e.incidentStatus()).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
        assertThat(e.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_3_LOW);
    }

    @Test
    void aCancelFromAnUnknownCallerEscalates() {
        IncidentDecodedEvent e = decoder.decode(order("ORDER_CANCEL_REQUESTED", null, null,
            List.of(item("CHEESE_CLASSIC", "PERSONAL", "THIN")), null, "2486"));

        assertThat(e.incidentStatus()).isEqualTo(IncidentStatus.COERCION_DURESS_ESCALATION);
        assertThat(e.priorityLevel()).isEqualTo(PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE);
    }

    @Test
    void theDeliveryAddressIncludesTheUnitAndAccessCode() {
        LocationPayload loc = new LocationPayload(51.0, -114.0, 5.0, Instant.now(), " 10 Main St ", " 4B ", " 1234 ");
        IncidentDecodedEvent e = decoder.decode(order("ORDER_PLACED", USER, loc, List.of(), null, null));

        assertThat(e.fullAddress()).isEqualTo("10 Main St, 4B (1234)");
        assertThat(e.coordinates().lat()).isEqualTo(51.0);
        assertThat(e.emergencyContact().relationship()).isEqualTo("Sibling");
    }

    @Test
    void blankUnitAndAccessCodeAreLeftOut() {
        LocationPayload loc = new LocationPayload(null, -114.0, null, null, "10 Main St", " ", null);
        assertThat(decoder.decode(order("ORDER_PLACED", USER, loc, List.of(), null, null)).fullAddress())
            .isEqualTo("10 Main St");

        LocationPayload loc2 = new LocationPayload(51.0, null, null, null, "10 Main St", null, "  ");
        assertThat(decoder.decode(order("ORDER_PLACED", USER, loc2, List.of(), null, null)).fullAddress())
            .isEqualTo("10 Main St");
    }

    @Test
    void withoutADeliveryAddressTheHomeAddressIsUsedAndNoCoordinatesAreInvented() {
        UserPayload noContact = new UserPayload("customer1", "n", "e", "p", "1 Home Rd", null);
        for (String address : Arrays.asList(null, " ")) {
            LocationPayload loc = new LocationPayload(null, null, null, null, address, "4B", "1");
            IncidentDecodedEvent e = decoder.decode(order("ORDER_PLACED", noContact, loc, List.of(), null, null));

            assertThat(e.fullAddress()).isEqualTo("1 Home Rd");
            assertThat(e.coordinates()).isNull();
            assertThat(e.emergencyContact()).isNull();
        }
    }

    @Test
    @SuppressWarnings("unchecked")
    void theCodebookListsEveryMapping() {
        Map<String, Object> book = decoder.getCodebook();

        assertThat((Map<String, String>) book.get("pizzas")).containsEntry("CHEESE_CLASSIC", "MEDICAL_EMERGENCY");
        assertThat((Map<String, String>) book.get("sizes")).containsEntry("LARGE", "PRIORITY_1_CRITICAL_IMMEDIATE");
        assertThat((Map<String, String>) book.get("crusts")).containsEntry("STUFFED", "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER");
        assertThat((Map<String, String>) book.get("addOnsAndExtras")).containsEntry("KETCHUP", "INDICATOR_BLEEDING");
        assertThat(book).containsEntry("duressCode", "9999");
    }

    @Test
    void aRegisteredPinIsHonouredByTheDecoder() {
        decoder.registerUserSafePin("new-user", "1111");
        UserPayload user = new UserPayload("new-user", null, null, null, null, null);

        IncidentDecodedEvent e = decoder.decode(order("ORDER_CANCEL_REQUESTED", user, null, List.of(), null, "1111"));

        assertThat(e.incidentStatus()).isEqualTo(IncidentStatus.CANCELLATION_REQUESTED);
    }
}
