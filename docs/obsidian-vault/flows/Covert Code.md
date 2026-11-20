---
type: flow
ecosystem: "[[Pizza Ecosystem]]"
---

# Covert Code

How a pizza order decodes into an incident. Decoding happens only in [[CovertIncidentDecoderService]] ([[Order Incident Adapter Service]]). The [[Order App]] and [[MenuService]] hold only plain item codes and names, never these meanings. Full spec: `documentation/implementation_plans/pizza_co_menu.md`.

Checked against `order_incident_adapter_service/src/main/java/com/pizzaco/adapter/service/CovertIncidentDecoderService.java`. If the decoder changes, update this note.

| Order element | Code | Field | Decodes to |
|---|---|---|---|
| Cheese Classic | `CHEESE_CLASSIC` | `menuItemId` | `MEDICAL_EMERGENCY` |
| Pepperoni Feast | `PEPPERONI_FEAST` | `menuItemId` | `DOMESTIC_DISTURBANCE` |
| Supreme Special | `SUPREME_SPECIAL` | `menuItemId` | `VIOLENT_ASSAULT` |
| Veggie Delight | `VEGGIE_DELIGHT` | `menuItemId` | `UNLAWFUL_CONFINEMENT_OR_STALKING` |
| Any other pizza | | `menuItemId` | `UNCLASSIFIED_SILENT_ALARM`, flagged for review |
| Personal / Medium / Large | `PERSONAL` / `MEDIUM` / `LARGE` | `size` | `PRIORITY_3_LOW` / `PRIORITY_2_URGENT` / `PRIORITY_1_CRITICAL_IMMEDIATE` |
| Thin / Regular / Stuffed | `THIN` / `REGULAR` / `STUFFED` | `crust` | `SUSPECT_FLED_SCENE` / `SUSPECT_ON_SCENE_UNARMED` / `SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER` |
| Creamy Garlic Dip | `DIP_CREAMY_GARLIC` | order add-on | `SILENT_APPROACH_NO_SIRENS` |
| Ranch Dip | `DIP_RANCH` | order add-on | `PARAMEDIC_CODE_BLUE` |
| 2L Sprite | `BEV_SPRITE_2L` | order add-on | `STAGE_EMS_NEARBY` |
| 2L Coca-Cola | `BEV_COKE_2L` | order add-on | `MULTIPLE_VICTIMS` |
| Extra Napkins | `EXTRA_NAPKINS` | order add-on | `CHILDREN_PRESENT_IN_RESIDENCE` |
| Veggies | `VEGGIES` | item add-on | `INDICATOR_NOT_MOVING` |
| Ketchup | `KETCHUP` | item extra | `INDICATOR_BLEEDING` |

## Event types and the safe PIN

| Order event | Decoded report status | Effect in [[CommandCenterService]] |
|---|---|---|
| `ORDER_PLACED` | `NEW_REPORT` | New incident, or a situation update if the user already has an open incident |
| `ORDER_MODIFIED` | `SITUATION_UPDATE` | Merges new indicators into the open incident and re-evaluates priority |
| `ORDER_CANCEL_REQUESTED` with the genuine safe PIN | `CANCELLATION_REQUESTED` | Closes the open incident and frees the responder |
| `ORDER_CANCEL_REQUESTED` with `9999`, a wrong PIN, or no PIN | `COERCION_DURESS_ESCALATION` | Escalates to `PRIORITY_1_CRITICAL_IMMEDIATE` and adds `COERCION_DURESS_ALERT` |

PIN checks live in [[InMemorySafePinVerifier]]. The cancel response says `ORDER_CANCELLED` whichever PIN was used ([[OrderService]]), so someone watching the screen learns nothing. The stored order status is not updated to cancelled, though, and later dispatch events keep advancing it (see Known gaps in `CLAUDE.md`).
