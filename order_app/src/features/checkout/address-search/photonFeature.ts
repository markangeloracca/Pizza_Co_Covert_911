/** Photon GeoJSON → domain types. Pure; no network, no state. */

import type { AddressSuggestion, ResolvedAddress } from './AddressSearchProvider';

const ACCURACY_ROOFTOP_M = 20;
const ACCURACY_STREET_M = 80;
const ACCURACY_AREA_M = 150;

export interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: PhotonProperties;
}

interface PhotonProperties {
  osm_id?: number;
  osm_type?: string;
  name?: string;
  housenumber?: string;
  street?: string;
  city?: string;
  district?: string;
  state?: string;
  postcode?: string;
}

function title(p: PhotonProperties): string {
  const street = [p.housenumber, p.street].filter(Boolean).join(' ');
  return street || p.name || '';
}

function subtitle(p: PhotonProperties): string {
  const isPoi = Boolean(p.name) && !p.housenumber;
  const locality = isPoi && p.street ? p.street : p.district;
  return [locality, p.city, p.state].filter(Boolean).join(', ');
}

function accuracy(p: PhotonProperties): number {
  if (p.housenumber) return ACCURACY_ROOFTOP_M;
  if (p.street) return ACCURACY_STREET_M;
  return ACCURACY_AREA_M;
}

export function toSuggestion(feature: PhotonFeature): AddressSuggestion | null {
  const p = feature.properties;
  if (!p) return null;

  const primary = title(p);
  if (!primary) return null;

  const secondary = subtitle(p);
  const id = `${p.osm_type ?? 'x'}${p.osm_id ?? `${primary}|${secondary}`}`;
  return { id, title: primary, subtitle: secondary };
}

export function toResolvedAddress(feature: PhotonFeature): ResolvedAddress | null {
  const p = feature.properties;
  const coordinates = feature.geometry?.coordinates;
  if (!p || !coordinates) return null;

  const [longitude, latitude] = coordinates;
  const primary = title(p);
  if (!primary) return null;

  return {
    formattedAddress: [primary, p.city, p.state].filter(Boolean).join(', '),
    latitude,
    longitude,
    accuracy: accuracy(p),
    city: p.city,
    region: p.state,
    postalCode: p.postcode,
  };
}
