/**
 * Design-system barrel.
 *
 * App screens import UI from here, not from individual files or packages
 * (react-native-skills: imports-design-system-folder). This keeps swapping or
 * restyling a primitive a one-file change.
 */

export { Brand } from './Brand';
export { Button } from './Button';
export type { ButtonProps, ButtonVariant } from './Button';
export { Card } from './Card';
export { Chip } from './Chip';
export { GlassSurface, liquidGlassAvailable } from './GlassSurface';
export { Icon } from './Icon';
export type { IconName, IconWeight } from './Icon';
export { PeekRow } from './PeekRow';
export { QuantityStepper } from './QuantityStepper';
export { SectionLabel } from './SectionLabel';
export { SelectableRow } from './SelectableRow';
export { TextField } from './TextField';

// Re-export the themed primitives through the same barrel.
export { ThemedText } from '@/components/themed-text';
export { ThemedView } from '@/components/themed-view';
