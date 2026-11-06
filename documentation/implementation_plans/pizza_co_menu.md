# Pizza Co. Covert Menu & Emergency Encoding Specification

## Overview & Explainer

**Pizza Co.** appears to customers and outside observers as an ordinary pizza delivery application. Beneath the surface, every menu selection acts as a structured, silent 911-style distress signal. When a user in danger places an order in `order_app`, they are covertly encoding the nature of their emergency, its severity, perpetrator status, and tactical hazards without ever typing or speaking a word that could alert an abuser or bystander.

### How the Encoding Works

1. **Menu Selection (Covert Input):**
   - **Pizza Choice (`productId` / `menuItemId`)** defines the primary **Incident Category** (the type of emergency).
   - **Pizza Size (`size`)** defines the **Priority / Severity Level** of the response.
   - **Pizza Crust (`crust`)** communicates the **Suspect Status** (whether a threat is present and/or armed).
   - **Add-Ons & Extras (`addOns` / `extras`)** attach **Tactical Flags & Situational Indicators** (such as medical trauma, children present, multiple victims, or a request for a silent approach without sirens).
   - **Delivery Instructions (`instructions` / `notes`)** allow free-text covert notes disguised as delivery preferences (e.g., *"Leave at door, please do not knock loudly"*).
   - **Promo / Loyalty Cancellation Code (`cancelCode`)** acts as a **Safe vs. Duress Verification** if an attacker forces the victim to cancel the order.

2. **Edge Separation (`order_app` & `order_service`):**
   - Neither the mobile app (`order_app`) nor the public-facing backend (`order_service`) stores or knows the emergency meanings. They only exchange standard pizza catalog codes (such as `PEPPERONI_FEAST`, `LARGE`, `DIP_CREAMY_GARLIC`).
   - `order_service` persists the pizza order and publishes a raw `orders.placed` event to Apache Kafka.

3. **Anti-Corruption Decoding (`order_incident_adapter_service`):**
   - The covert mapping lives exclusively inside `order_incident_adapter_service`.
   - It consumes `orders.placed`, translates the pizza, size, crust, add-ons, and extras into structured emergency fields, and publishes an `incidents.decoded` event to `command_center_service` for triage and responder dispatch.

---

## Complete Covert Menu & Code Reference Table

The table below consolidates all Pizza Co. menu items, customization options, add-ons, extras, and cancellation codes alongside their internal system codes, decoded emergency enumerations, and operational meanings.

| Menu Element | Category / Kind | Item Code (`productId` / Code) | Decoded System Value | Operational Meaning |
| :--- | :--- | :--- | :--- | :--- |
| **Cheese Classic** | Pizza (`menuItemId`) | `CHEESE_CLASSIC` | `MEDICAL_EMERGENCY` | Medical emergency requiring urgent paramedic or health intervention. |
| **Pepperoni Feast** | Pizza (`menuItemId`) | `PEPPERONI_FEAST` | `DOMESTIC_DISTURBANCE` | Domestic dispute, intimate partner violence, or household safety threat. |
| **Supreme Special** | Pizza (`menuItemId`) | `SUPREME_SPECIAL` | `VIOLENT_ASSAULT` | Active physical violence, assault, or immediate physical attack. |
| **Veggie Delight** | Pizza (`menuItemId`) | `VEGGIE_DELIGHT` | `UNLAWFUL_CONFINEMENT_OR_STALKING` | Unlawful confinement, kidnapping, or active stalking/harassment. |
| *Any Unrecognized Pizza* | Pizza (Fallback) | `*` *(unmapped ID)* | `UNCLASSIFIED_SILENT_ALARM` | Unrecognized item code; triggers a silent alarm flagged for human operator review. |
| **Personal Size** | Pizza Size (`size`) | `PERSONAL` | `PRIORITY_3_LOW` | Lower-urgency concern or non-immediate threat level. |
| **Medium Size** | Pizza Size (`size`) | `MEDIUM` | `PRIORITY_2_URGENT` | Urgent, escalating situation requiring prompt responder dispatch. |
| **Large Size** | Pizza Size (`size`) | `LARGE` | `PRIORITY_1_CRITICAL_IMMEDIATE` | Critical, life-threatening emergency requiring immediate dispatch. |
| *Missing / Other Size* | Pizza Size (Fallback) | `*` *(null or unmapped)* | `PRIORITY_1_CRITICAL_IMMEDIATE` | Fail-safe default: treats omitted or unknown size as highest priority. |
| **Thin Crust** | Pizza Crust (`crust`) | `THIN` | `SUSPECT_FLED_SCENE` | Assailant or perpetrator has fled the immediate scene. |
| **Regular Crust** | Pizza Crust (`crust`) | `REGULAR` | `SUSPECT_ON_SCENE_UNARMED` | Assailant is currently on scene; no weapon observed. |
| **Stuffed Crust** | Pizza Crust (`crust`) | `STUFFED` | `SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER` | Assailant is on scene and armed, or victim faces imminent lethal danger. |
| *Missing / Other Crust* | Pizza Crust (Fallback) | `*` *(null or unmapped)* | `UNKNOWN` | Suspect presence or weapon status is unknown. |
| **Creamy Garlic Dip** | Order Add-On (`addOns`) | `DIP_CREAMY_GARLIC` | `SILENT_APPROACH_NO_SIRENS` | **No sirens/lights:** Responders must approach silently to avoid alerting the threat. |
| **Ranch Dip** | Order Add-On (`addOns`) | `DIP_RANCH` | `PARAMEDIC_CODE_BLUE` | **Code Blue:** Severe medical distress, cardiac arrest, or life-support emergency. |
| **2L Sprite** | Order Add-On (`addOns`) | `BEV_SPRITE_2L` | `STAGE_EMS_NEARBY` | **Stage EMS:** Paramedics should stage nearby and wait for police/responders to secure the scene. |
| **2L Coca-Cola** | Order Add-On (`addOns`) | `BEV_COKE_2L` | `MULTIPLE_VICTIMS` | **Multiple Victims:** More than one person is injured or endangered at the location. |
| **Extra Napkins** | Order Add-On (`addOns`) | `EXTRA_NAPKINS` | `CHILDREN_PRESENT_IN_RESIDENCE` | **Children Present:** Minors are inside the residence/location; exercise extreme caution. |
| **Veggies Topping** | Item Add-On (`items[].addOns`) | `VEGGIES` | `INDICATOR_NOT_MOVING` | **Victim Immobilized:** A person at the scene is unresponsive or not moving. |
| **Ketchup Packet** | Item Extra (`items[].extras`) | `KETCHUP` | `INDICATOR_BLEEDING` | **Active Bleeding:** A person at the scene is actively bleeding and requires trauma care. |
| **Duress / Invalid Code** | Cancel Code (`cancelCode`) | `9999` *(or unverified PIN)* | `COERCION_DURESS_ESCALATION` | **Coerced Cancel:** Victim is forced to cancel under duress; escalates to `PRIORITY_1_CRITICAL_IMMEDIATE`. |
| **Verified Safe PIN** | Cancel Code (`cancelCode`) | `<safePin>` | `CANCELLATION_REQUESTED` | **Genuine Cancel:** Verified against user's registered `safePin`; requests incident cancellation. |

---

## Detailed Breakdown by Order Component

### 1. Base Pizzas → Incident Category (`incidentCategory`)

The first pizza in the cart (`items[0].productId` / `items[0].menuItemId`) determines the primary classification of the emergency.

| Menu Display Name | Code (`productId` / `menuItemId`) | Decoded `incidentCategory` | When a User Selects This |
| :--- | :--- | :--- | :--- |
| **Cheese Classic** | `CHEESE_CLASSIC` | `MEDICAL_EMERGENCY` | Someone is experiencing a sudden medical crisis, injury, or health emergency. |
| **Pepperoni Feast** | `PEPPERONI_FEAST` | `DOMESTIC_DISTURBANCE` | The user is experiencing domestic abuse, a volatile household dispute, or family violence. |
| **Supreme Special** | `SUPREME_SPECIAL` | `VIOLENT_ASSAULT` | An active physical attack, battery, or violent crime is taking place. |
| **Veggie Delight** | `VEGGIE_DELIGHT` | `UNLAWFUL_CONFINEMENT_OR_STALKING` | The user is being held against their will, trapped, or followed/stalked. |

### 2. Pizza Size → Priority Level (`priorityLevel`)

The selected pizza size maps directly to triage severity in the Command Center.

| Menu Display Name | Code (`size`) | Decoded `priorityLevel` | Triage Handling |
| :--- | :--- | :--- | :--- |
| **Personal (10")** | `PERSONAL` | `PRIORITY_3_LOW` | Standard triage queue; situation is currently stable or preventive. |
| **Medium (12")** | `MEDIUM` | `PRIORITY_2_URGENT` | High-priority dispatch; situation is active and escalating. |
| **Large (14")** | `LARGE` | `PRIORITY_1_CRITICAL_IMMEDIATE` | Immediate top-priority dispatch; life or safety is in immediate jeopardy. |

### 3. Pizza Crust → Suspect Status (`suspectStatus`)

The crust selection informs responders about the perpetrator's proximity and weapon status before they arrive on scene.

| Menu Display Name | Code (`crust`) | Decoded `suspectStatus` | Responder Guidance |
| :--- | :--- | :--- | :--- |
| **Thin Crust** | `THIN` | `SUSPECT_FLED_SCENE` | Perpetrator has left the location; focus on victim aid and perimeter check. |
| **Regular Hand-Tossed** | `REGULAR` | `SUSPECT_ON_SCENE_UNARMED` | Perpetrator is still present at the location; no weapons reported. |
| **Stuffed Crust** | `STUFFED` | `SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER` | Perpetrator is on scene with a weapon or poses an immediate lethal threat. |

### 4. Add-Ons & Extras → Tactical Flags & Indicators (`tacticalFlags`)

Users can attach any combination of dips, beverages, sides, toppings, and condiments to communicate critical scene details. Multiple selections accumulate as an array of flags.

| Menu Display Name | Field Location | Code | Decoded Flag / Indicator | Operational Meaning |
| :--- | :--- | :--- | :--- | :--- |
| **Creamy Garlic Dip** | Order `addOns[]` | `DIP_CREAMY_GARLIC` | `SILENT_APPROACH_NO_SIRENS` | Cut sirens and emergency lights before approaching; audible alarms could trigger retaliation. |
| **Ranch Dip** | Order `addOns[]` | `DIP_RANCH` | `PARAMEDIC_CODE_BLUE` | Unconscious or non-breathing individual; prioritize advanced life support (ALS). |
| **2L Sprite** | Order `addOns[]` | `BEV_SPRITE_2L` | `STAGE_EMS_NEARBY` | Scene is unsafe for unarmed medics; stage ambulance nearby until cleared by responders. |
| **2L Coca-Cola** | Order `addOns[]` | `BEV_COKE_2L` | `MULTIPLE_VICTIMS` | Multiple casualties or endangered individuals require assistance. |
| **Extra Napkins** | Order `addOns[]` | `EXTRA_NAPKINS` | `CHILDREN_PRESENT_IN_RESIDENCE` | Children are present at the scene; prioritize child safety and de-escalation. |
| **Veggies** | Item `items[].addOns[]` | `VEGGIES` | `INDICATOR_NOT_MOVING` | A person at the location is immobilized, unconscious, or unable to move. |
| **Ketchup** | Item `items[].extras[]` | `KETCHUP` | `INDICATOR_BLEEDING` | A person at the location has sustained a bleeding injury. |

### 5. Order Lifecycle & Duress Cancellation Codes (`incidentStatus`)

If an abuser notices the phone or forces the user to cancel the pizza order, the app asks for a "Promo or Loyalty Code" to confirm cancellation (`POST /api/v1/order/{orderId}/cancel`).

| Action / Code Entered | Event Type | Code (`cancelCode`) | Decoded `incidentStatus` | System Behavior |
| :--- | :--- | :--- | :--- | :--- |
| **Initial Checkout** | `ORDER_PLACED` | *(none)* | `NEW_REPORT` | Opens a new emergency incident and triggers responder matching. |
| **Order Modification** | `ORDER_MODIFIED` | *(none)* | `SITUATION_UPDATE` | Appends new tactical flags/notes to the user's open incident and re-evaluates priority. |
| **Duress Cancellation** | `ORDER_CANCEL_REQUESTED` | `9999` *(or any non-safe PIN)* | `COERCION_DURESS_ESCALATION` | App displays `"Order Cancelled Successfully"` to deceive the abuser, but silently escalates the open incident to `PRIORITY_1_CRITICAL_IMMEDIATE`. |
| **Safe Cancellation** | `ORDER_CANCEL_REQUESTED` | `<user_safe_pin>` | `CANCELLATION_REQUESTED` | Verified safe PIN confirms the user is genuinely safe; marks the incident for cancellation. |

---

## End-to-End Decoding Example

### 1. Covert Order Placed by Customer (`orders.placed`)

A customer in danger selects a **Large Supreme Special** with **Stuffed Crust**, adds **Creamy Garlic Dip**, **2L Sprite**, and **Extra Napkins**, and includes a delivery note:

```json
{
  "eventId": "11111111-1111-1111-1111-111111111111",
  "eventType": "ORDER_PLACED",
  "occurredAt": "2026-10-26T23:45:00Z",
  "orderId": "22222222-2222-2222-2222-222222222222",
  "orderType": "DELIVERY",
  "user": {
    "userId": "00000000-0000-0000-0000-000000000001",
    "name": "Jane Doe",
    "phone": "+15555550100",
    "homeAddress": "123 Example St NW"
  },
  "location": {
    "lat": 51.05342,
    "lng": -114.08419,
    "accuracyMeters": 4.5,
    "capturedAt": "2026-10-26T23:44:58Z",
    "address": "123 Example St NW",
    "unit": "Apt 304",
    "accessCode": "Buzz 304"
  },
  "items": [
    {
      "menuItemId": "SUPREME_SPECIAL",
      "quantity": 1,
      "size": "LARGE",
      "crust": "STUFFED",
      "addOns": ["VEGGIES"],
      "extras": ["KETCHUP"]
    }
  ],
  "addOns": ["DIP_CREAMY_GARLIC", "BEV_SPRITE_2L", "EXTRA_NAPKINS"],
  "notes": "Leave at door, please do not knock loudly."
}
```

### 2. Decoded Incident Published by Adapter (`incidents.decoded`)

`order_incident_adapter_service` translates the order above into the following dispatch payload for `command_center_service`:

- **`SUPREME_SPECIAL`** → `VIOLENT_ASSAULT`
- **`LARGE`** → `PRIORITY_1_CRITICAL_IMMEDIATE`
- **`STUFFED`** → `SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER`
- **`DIP_CREAMY_GARLIC` + `BEV_SPRITE_2L` + `EXTRA_NAPKINS`** → `["SILENT_APPROACH_NO_SIRENS", "STAGE_EMS_NEARBY", "CHILDREN_PRESENT_IN_RESIDENCE"]`

```json
{
  "eventId": "33333333-3333-3333-3333-333333333333",
  "eventType": "INCIDENT_DECODED",
  "occurredAt": "2026-10-26T23:45:01Z",
  "incidentId": "44444444-4444-4444-4444-444444444444",
  "sourceEventId": "11111111-1111-1111-1111-111111111111",
  "sourceEventType": "ORDER_PLACED",
  "sourceOrderId": "22222222-2222-2222-2222-222222222222",
  "victimId": "00000000-0000-0000-0000-000000000001",
  "victimName": "Jane Doe",
  "victimPhone": "+15555550100",
  "homeAddress": "123 Example St NW",
  "incidentCategory": "VIOLENT_ASSAULT",
  "priorityLevel": "PRIORITY_1_CRITICAL_IMMEDIATE",
  "suspectStatus": "SUSPECT_ON_SCENE_ARMED_OR_IMMINENT_DANGER",
  "tacticalFlags": [
    "SILENT_APPROACH_NO_SIRENS",
    "STAGE_EMS_NEARBY",
    "CHILDREN_PRESENT_IN_RESIDENCE"
  ],
  "unrecognized": [],
  "coordinates": {
    "lat": 51.05342,
    "lng": -114.08419,
    "accuracyMeters": 4.5,
    "capturedAt": "2026-10-26T23:44:58Z"
  },
  "fullAddress": "123 Example St NW, Apt 304 (Buzz 304)",
  "rawCovertNotes": "Leave at door, please do not knock loudly.",
  "incidentStatus": "NEW_REPORT",
  "decodedAt": "2026-10-26T23:45:01Z"
}
```

---

## Core Design & Safety Rules

1. **Single Source of Truth:** The covert mapping is strictly isolated within `order_incident_adapter_service` (`CovertIncidentDecoderService`). No emergency meanings or enum names ever appear in `order_app`, `auth_service`, or `order_service`.
2. **Never Drop an Order (Fail-Safe Defaults):** Every order is treated as a potential emergency. If an order contains an unrecognized pizza ID, size, crust, or add-on:
   - Unknown pizza defaults to `UNCLASSIFIED_SILENT_ALARM`.
   - Missing or unknown size defaults to `PRIORITY_1_CRITICAL_IMMEDIATE`.
   - Unknown item codes are preserved in the `unrecognized` array so a human dispatcher in the Command Center can review them immediately.
3. **Covert Status Feedback:** As responders accept the dispatch (`ACCEPTED`), travel (`EN_ROUTE`), and arrive (`ON_SCENE`), the customer's app displays ordinary pizza tracker statuses (`PREPARING_IN_KITCHEN` → `IN_THE_OVEN` → `OUT_FOR_DELIVERY` → `DELIVERED`) to silently reassure the victim that help is on the way.
