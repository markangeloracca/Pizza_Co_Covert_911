/**
 * Client-side presentation map.
 *
 * The backend menu (`GET /menu`) is intentionally plain: ids, names,
 * descriptions, prices — no imagery. To keep the storefront attractive without
 * putting anything meaningful in API responses, the app maps each product and
 * option code to a bundled-looking image URL and an SF Symbol here, on-device.
 *
 * Covertness (CLAUDE.md): these are ordinary food photos and generic glyphs.
 * They carry NO decoded meaning — decoding lives only in command_center.
 */

import type { IconName } from '@/components/ui';

const UNSPLASH = (id: string) =>
  `https://images.unsplash.com/photo-${id}?w=640&q=80&auto=format&fit=crop`;

/** productId → hero/card image. Falls back to a generic pizza photo. */
const PRODUCT_IMAGES: Record<string, string> = {
  CHEESE_CLASSIC: UNSPLASH('1513104890138-7c749659a591'),
  PEPPERONI_FEAST: UNSPLASH('1628840042765-356cda07504e'),
  SUPREME_SPECIAL: UNSPLASH('1565299624946-b28f40a0ae38'),
  VEGGIE_DELIGHT: UNSPLASH('1574071318508-1cdbab80d002'),
};

const FALLBACK_IMAGE = UNSPLASH('1513104890138-7c749659a591');

export function imageForProduct(productId: string): string {
  return PRODUCT_IMAGES[productId] ?? FALLBACK_IMAGE;
}

/** Option code → SF Symbol for the selectable rows. Generic, meaning-free. */
const OPTION_ICONS: Record<string, IconName> = {
  // Sizes
  PERSONAL: 'circle',
  MEDIUM: 'circle.circle',
  LARGE: 'circle.circle.fill',
  // Crusts
  THIN: 'rectangle',
  REGULAR: 'rectangle.fill',
  STUFFED: 'rectangle.inset.filled',
  // Order add-ons
  DIP_CREAMY_GARLIC: 'cup.and.saucer.fill',
  DIP_RANCH: 'cup.and.saucer.fill',
  BEV_SPRITE_2L: 'waterbottle.fill',
  BEV_COKE_2L: 'waterbottle.fill',
  EXTRA_NAPKINS: 'doc.plaintext.fill',
  // Item add-ons / extras
  VEGGIES: 'leaf.fill',
  KETCHUP: 'drop.fill',
};

const FALLBACK_ICON: IconName = 'plus.circle.fill';

export function iconForOption(code: string): IconName {
  return OPTION_ICONS[code] ?? FALLBACK_ICON;
}
