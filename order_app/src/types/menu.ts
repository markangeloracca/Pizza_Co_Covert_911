/**
 * Menu domain types.
 *
 * The pizza app ships a PLAIN menu: ids, names, prices, images. It holds NONE
 * of the covert meanings — decoding happens only in command_center_service.
 * As far as this code is concerned, these are just pizzas and toppings.
 *
 * Shape mirrors the backend `MenuCatalogResponse` (order_service):
 *   pizzas:     PizzaMenuItem { productId, name, description, basePrice }
 *   sizes/crusts/addOns/itemAddOns/itemExtras: MenuOption { code, name, price }
 * Backend prices are decimal dollars; we convert to integer cents at the HTTP
 * boundary so the whole UI keeps its float-safe cents convention.
 */

export type MenuItemId = string;
export type OptionCode = string;

/** A pizza. `id` is the backend `productId`. */
export interface MenuItem {
  id: MenuItemId;
  name: string;
  description: string;
  /** Base price in cents (float-safe money). */
  basePriceCents: number;
  /** Client-side mapped image (not part of the API response). */
  imageUrl: string;
}

/** A selectable option: size, crust, order add-on, item add-on, or item extra. */
export interface MenuOption {
  code: OptionCode;
  name: string;
  /** Surcharge in cents added to the line (0 for no-cost options). */
  priceCents: number;
  /** Client-side mapped SF Symbol for the selectable row. */
  icon: import('@/components/ui').IconName;
}

/** The option groups the catalog is split into. */
export type MenuOptionGroup =
  | 'size'
  | 'crust'
  | 'orderAddOn'
  | 'itemAddOn'
  | 'itemExtra';
