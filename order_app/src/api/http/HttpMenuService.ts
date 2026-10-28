/**
 * Live MenuService — GET /menu through the gateway.
 *
 * Maps the backend `MenuCatalogResponse` into our domain `MenuCatalog`:
 *   pizzas     → items        (productId → id, basePrice → basePriceCents)
 *   sizes      → sizes
 *   crusts     → crusts
 *   addOns     → orderAddOns   (order-level, CreateOrderRequest.addOns)
 *   itemAddOns → itemAddOns
 *   itemExtras → itemExtras
 *
 * Backend prices are decimal dollars (BigDecimal, serialized as a JSON number
 * or string); we convert to integer cents here so the UI stays float-safe.
 * Images and icons are attached client-side (see data/menuImages) — the API
 * response itself carries no imagery (covertness rule).
 */

import { http } from '@/api/http/httpClient';
import type { MenuCatalog, MenuService } from '@/api/types';
import type { MenuItem, MenuOption } from '@/types/menu';
import { iconForOption, imageForProduct } from '@/data/menuImages';

/** Raw server shapes (intentionally loose; validated into domain types). */
interface RawPizza {
  productId: string;
  name: string;
  description?: string;
  basePrice: number | string;
}
interface RawOption {
  code: string;
  name: string;
  price: number | string;
}
interface RawCatalog {
  pizzas?: RawPizza[];
  sizes?: RawOption[];
  crusts?: RawOption[];
  addOns?: RawOption[];
  itemAddOns?: RawOption[];
  itemExtras?: RawOption[];
}

/** Dollars (number or string) → integer cents, rounded to avoid float drift. */
function toCents(dollars: number | string | undefined): number {
  const value = typeof dollars === 'string' ? Number.parseFloat(dollars) : dollars;
  return Number.isFinite(value) ? Math.round((value as number) * 100) : 0;
}

function toItem(raw: RawPizza): MenuItem {
  return {
    id: raw.productId,
    name: raw.name,
    description: raw.description ?? '',
    basePriceCents: toCents(raw.basePrice),
    imageUrl: imageForProduct(raw.productId),
  };
}

function toOption(raw: RawOption): MenuOption {
  return {
    code: raw.code,
    name: raw.name,
    priceCents: toCents(raw.price),
    icon: iconForOption(raw.code),
  };
}

export class HttpMenuService implements MenuService {
  async getMenu(signal?: AbortSignal): Promise<MenuCatalog> {
    const raw = await http.get<RawCatalog>('/menu', { signal });
    return {
      items: (raw.pizzas ?? []).map(toItem),
      sizes: (raw.sizes ?? []).map(toOption),
      crusts: (raw.crusts ?? []).map(toOption),
      orderAddOns: (raw.addOns ?? []).map(toOption),
      itemAddOns: (raw.itemAddOns ?? []).map(toOption),
      itemExtras: (raw.itemExtras ?? []).map(toOption),
    };
  }
}
