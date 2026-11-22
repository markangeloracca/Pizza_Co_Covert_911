/** The one place the address provider is chosen (DIP). */

import type { AddressSearchArea, AddressSearchProvider } from './AddressSearchProvider';
import { PhotonAddressSearchProvider } from './PhotonAddressSearchProvider';

export const addressSearchProvider: AddressSearchProvider =
  new PhotonAddressSearchProvider();

/** Calgary centre, bounded to Alberta so a half-typed street stays local. */
export const DELIVERY_AREA: AddressSearchArea = {
  latitude: 51.0447,
  longitude: -114.0719,
  bounds: [-120.0, 48.99, -109.99, 60.0],
};
