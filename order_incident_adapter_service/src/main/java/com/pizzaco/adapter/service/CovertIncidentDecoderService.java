package com.pizzaco.adapter.service;

import com.pizzaco.adapter.model.IncidentCategory;
import com.pizzaco.adapter.model.IncidentDecodedEvent;
import com.pizzaco.adapter.model.IncidentStatus;
import com.pizzaco.adapter.model.OrderPlacedEvent;
import com.pizzaco.adapter.model.PriorityLevel;
import com.pizzaco.adapter.model.SuspectStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

/**
 * Single source of truth for decoding covert pizza orders into emergency incidents
 * as specified in pizza_co_menu.md.
 */
@Service
public class CovertIncidentDecoderService implements IncidentDecoder {

    public static final String DURESS_CODE = InMemorySafePinVerifier.DURESS_CODE;

    public static final String FLAG_SILENT_APPROACH = "SILENT_APPROACH_NO_SIRENS";
    public static final String FLAG_PARAMEDIC_CODE_BLUE = "PARAMEDIC_CODE_BLUE";
    public static final String FLAG_STAGE_EMS_NEARBY = "STAGE_EMS_NEARBY";
    public static final String FLAG_MULTIPLE_VICTIMS = "MULTIPLE_VICTIMS";
    public static final String FLAG_CHILDREN_PRESENT = "CHILDREN_PRESENT_IN_RESIDENCE";
    public static final String FLAG_INDICATOR_NOT_MOVING = "INDICATOR_NOT_MOVING";
    public static final String FLAG_INDICATOR_BLEEDING = "INDICATOR_BLEEDING";

    private final SafePinVerifier safePinVerifier;

    public CovertIncidentDecoderService() {
        this(new InMemorySafePinVerifier());
    }

    @Autowired
    public CovertIncidentDecoderService(SafePinVerifier safePinVerifier) {
        this.safePinVerifier = safePinVerifier;
    }

    public void registerUserSafePin(String userId, String safePin) {
        safePinVerifier.registerUserSafePin(userId, safePin);
    }

    @Override
    public Map<String, Object> getCodebook() {
        return Map.of(
            "pizzas", Map.of(
                "CHEESE_CLASSIC", "MEDICAL_EMERGENCY",
                "PEPPERONI_FEAST", "DOMESTIC_DISTURBANCE",
                "SUPREME_SPECIAL", "VIOLENT_ASSAULT",
                "VEGGIE_DELIGHT", "UNLAWFUL_CONFINEMENT_OR_STALKING",
                "*", "UNCLASSIFIED_SILENT_ALARM"
            ),
            "sizes", Map.of(
                "PERSONAL", "PRIORITY_3_LOW",
                "MEDIUM", "PRIORITY_2_URGENT",
                "LARGE", "PRIORITY_1_CRITICAL_IMMEDIATE",
                "*", "PRIORITY_1_CRITICAL_IMMEDIATE"
            ),
            "crusts", Map.of(
                "THIN", "SUSPECT_FLED_SCENE",
                "REGULAR", "SUSPECT_ON_SCENE_UNARMED",
                "STUFFED", "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
                "*", "UNKNOWN"
            ),
            "addOnsAndExtras", Map.of(
                "DIP_CREAMY_GARLIC", FLAG_SILENT_APPROACH,
                "DIP_RANCH", FLAG_PARAMEDIC_CODE_BLUE,
                "BEV_SPRITE_2L", FLAG_STAGE_EMS_NEARBY,
                "BEV_COKE_2L", FLAG_MULTIPLE_VICTIMS,
                "EXTRA_NAPKINS", FLAG_CHILDREN_PRESENT,
                "VEGGIES", FLAG_INDICATOR_NOT_MOVING,
                "KETCHUP", FLAG_INDICATOR_BLEEDING
            ),
            "duressCode", DURESS_CODE
        );
    }

    @Override
    public IncidentDecodedEvent decode(OrderPlacedEvent orderEvent) {
        if (orderEvent == null) {
            throw new IllegalArgumentException("OrderPlacedEvent must not be null");
        }

        List<String> unrecognized = new ArrayList<>();
        Set<String> tacticalFlags = new LinkedHashSet<>();

        OrderPlacedEvent.OrderItemPayload primaryItem =
            (orderEvent.items() != null && !orderEvent.items().isEmpty())
                ? orderEvent.items().get(0)
                : null;

        IncidentCategory category = decodeCategory(primaryItem, unrecognized);
        PriorityLevel priority = decodePriority(primaryItem, unrecognized);
        SuspectStatus suspectStatus = decodeSuspectStatus(primaryItem, unrecognized);

        // Decode item-level addOns (e.g., VEGGIES) and extras (e.g., KETCHUP) across items
        if (orderEvent.items() != null) {
            for (OrderPlacedEvent.OrderItemPayload item : orderEvent.items()) {
                if (item == null) {
                    continue;
                }
                if (item.addOns() != null) {
                    for (String itemAddOn : item.addOns()) {
                        decodeAddOnOrExtra(itemAddOn, tacticalFlags, unrecognized);
                    }
                }
                if (item.extras() != null) {
                    for (String itemExtra : item.extras()) {
                        decodeAddOnOrExtra(itemExtra, tacticalFlags, unrecognized);
                    }
                }
            }
        }

        // Decode order-level addOns (dips, beverages, napkins)
        if (orderEvent.addOns() != null) {
            for (String addOn : orderEvent.addOns()) {
                decodeAddOnOrExtra(addOn, tacticalFlags, unrecognized);
            }
        }

        String victimId = orderEvent.user() != null ? orderEvent.user().userId() : null;
        IncidentStatus incidentStatus = decodeIncidentStatus(orderEvent.eventType(), victimId, orderEvent.cancelCode());

        // Coerced/duress cancellation always escalates priority to PRIORITY_1_CRITICAL_IMMEDIATE
        if (incidentStatus == IncidentStatus.COERCION_DURESS_ESCALATION) {
            priority = PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE;
        }

        Instant now = Instant.now();
        return new IncidentDecodedEvent(
            UUID.randomUUID().toString(),
            "INCIDENT_DECODED",
            now,
            UUID.randomUUID().toString(),
            orderEvent.eventId(),
            orderEvent.eventType() != null ? orderEvent.eventType() : "ORDER_PLACED",
            orderEvent.orderId(),
            victimId,
            orderEvent.user() != null ? orderEvent.user().phone() : null,
            orderEvent.user() != null ? orderEvent.user().name() : null,
            orderEvent.user() != null ? orderEvent.user().homeAddress() : null,
            mapEmergencyContact(orderEvent.user()),
            category,
            priority,
            suspectStatus,
            List.copyOf(tacticalFlags),
            List.copyOf(unrecognized),
            mapCoordinates(orderEvent.location()),
            buildFullAddress(orderEvent.location(), orderEvent.user()),
            orderEvent.notes(),
            incidentStatus,
            now
        );
    }

    private IncidentCategory decodeCategory(
        OrderPlacedEvent.OrderItemPayload primaryItem,
        List<String> unrecognized
    ) {
        if (primaryItem == null || primaryItem.menuItemId() == null || primaryItem.menuItemId().isBlank()) {
            unrecognized.add("MISSING_MENU_ITEM_ID");
            return IncidentCategory.UNCLASSIFIED_SILENT_ALARM;
        }

        String code = primaryItem.menuItemId().trim().toUpperCase(Locale.ROOT);
        return switch (code) {
            case "CHEESE_CLASSIC" -> IncidentCategory.MEDICAL_EMERGENCY;
            case "PEPPERONI_FEAST" -> IncidentCategory.DOMESTIC_DISTURBANCE;
            case "SUPREME_SPECIAL" -> IncidentCategory.VIOLENT_ASSAULT;
            case "VEGGIE_DELIGHT" -> IncidentCategory.UNLAWFUL_CONFINEMENT_OR_STALKING;
            default -> {
                unrecognized.add(primaryItem.menuItemId().trim());
                yield IncidentCategory.UNCLASSIFIED_SILENT_ALARM;
            }
        };
    }

    private PriorityLevel decodePriority(
        OrderPlacedEvent.OrderItemPayload primaryItem,
        List<String> unrecognized
    ) {
        if (primaryItem == null || primaryItem.size() == null || primaryItem.size().isBlank()) {
            return PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE;
        }

        String sizeCode = primaryItem.size().trim().toUpperCase(Locale.ROOT);
        return switch (sizeCode) {
            case "PERSONAL" -> PriorityLevel.PRIORITY_3_LOW;
            case "MEDIUM" -> PriorityLevel.PRIORITY_2_URGENT;
            case "LARGE" -> PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE;
            default -> {
                unrecognized.add(primaryItem.size().trim());
                yield PriorityLevel.PRIORITY_1_CRITICAL_IMMEDIATE;
            }
        };
    }

    private SuspectStatus decodeSuspectStatus(
        OrderPlacedEvent.OrderItemPayload primaryItem,
        List<String> unrecognized
    ) {
        if (primaryItem == null || primaryItem.crust() == null || primaryItem.crust().isBlank()) {
            return SuspectStatus.UNKNOWN;
        }

        String crustCode = primaryItem.crust().trim().toUpperCase(Locale.ROOT);
        return switch (crustCode) {
            case "THIN" -> SuspectStatus.SUSPECT_FLED_SCENE;
            case "REGULAR" -> SuspectStatus.SUSPECT_ON_SCENE_UNARMED;
            case "STUFFED" -> SuspectStatus.SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER;
            default -> {
                unrecognized.add(primaryItem.crust().trim());
                yield SuspectStatus.UNKNOWN;
            }
        };
    }

    private void decodeAddOnOrExtra(
        String rawCode,
        Set<String> tacticalFlags,
        List<String> unrecognized
    ) {
        if (rawCode == null || rawCode.isBlank()) {
            return;
        }

        String normalized = rawCode.trim().toUpperCase(Locale.ROOT);
        switch (normalized) {
            case "DIP_CREAMY_GARLIC" -> tacticalFlags.add(FLAG_SILENT_APPROACH);
            case "DIP_RANCH" -> tacticalFlags.add(FLAG_PARAMEDIC_CODE_BLUE);
            case "BEV_SPRITE_2L" -> tacticalFlags.add(FLAG_STAGE_EMS_NEARBY);
            case "BEV_COKE_2L" -> tacticalFlags.add(FLAG_MULTIPLE_VICTIMS);
            case "EXTRA_NAPKINS" -> tacticalFlags.add(FLAG_CHILDREN_PRESENT);
            case "VEGGIES" -> tacticalFlags.add(FLAG_INDICATOR_NOT_MOVING);
            case "KETCHUP" -> tacticalFlags.add(FLAG_INDICATOR_BLEEDING);
            default -> unrecognized.add(rawCode.trim());
        }
    }

    private IncidentStatus decodeIncidentStatus(String eventType, String victimId, String cancelCode) {
        if (eventType == null) {
            return IncidentStatus.NEW_REPORT;
        }

        return switch (eventType.trim().toUpperCase(Locale.ROOT)) {
            case "ORDER_MODIFIED" -> IncidentStatus.SITUATION_UPDATE;
            case "ORDER_CANCEL_REQUESTED" -> safePinVerifier.evaluateCancelCode(victimId, cancelCode);
            default -> IncidentStatus.NEW_REPORT;
        };
    }

    private IncidentDecodedEvent.EmergencyContact mapEmergencyContact(OrderPlacedEvent.UserPayload user) {
        if (user == null || user.emergencyContact() == null) {
            return null;
        }
        return new IncidentDecodedEvent.EmergencyContact(
            user.emergencyContact().name(),
            user.emergencyContact().phone(),
            user.emergencyContact().relationship()
        );
    }

    private IncidentDecodedEvent.Coordinates mapCoordinates(OrderPlacedEvent.LocationPayload location) {
        if (location == null || (location.lat() == null && location.lng() == null)) {
            return null;
        }
        return new IncidentDecodedEvent.Coordinates(
            location.lat(),
            location.lng(),
            location.accuracyMeters(),
            location.capturedAt()
        );
    }

    private String buildFullAddress(
        OrderPlacedEvent.LocationPayload location,
        OrderPlacedEvent.UserPayload user
    ) {
        if (location != null && location.address() != null && !location.address().isBlank()) {
            StringBuilder sb = new StringBuilder(location.address().trim());
            if (location.unit() != null && !location.unit().isBlank()) {
                sb.append(", ").append(location.unit().trim());
            }
            if (location.accessCode() != null && !location.accessCode().isBlank()) {
                sb.append(" (").append(location.accessCode().trim()).append(")");
            }
            return sb.toString();
        }
        return user != null ? user.homeAddress() : null;
    }
}
