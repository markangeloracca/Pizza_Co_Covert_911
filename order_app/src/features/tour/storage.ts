/** The one place the walkthrough store is chosen (DIP). */

import { Platform } from 'react-native';

import { MemoryTourStorage } from './MemoryTourStorage';
import { SecureTourStorage } from './SecureTourStorage';
import type { TourStorage } from './TourStorage';

export const tourStorage: TourStorage =
  Platform.OS === 'web' ? new MemoryTourStorage() : new SecureTourStorage();
