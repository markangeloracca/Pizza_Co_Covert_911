/**
 * A selectable option (size, crust, add-on, extra) that can be swiped aside to
 * peek at its guide line.
 *
 * Used by the customize screen and by checkout's order-level add-ons, so both
 * behave identically. Options the backend has no line for get no gesture and
 * render exactly as a plain SelectableRow.
 */

import { PeekRow, SelectableRow } from '@/components/ui';
import { Radii } from '@/constants/theme';
import { useGuide } from '@/store/codebook';
import type { MenuOption } from '@/types/menu';
import { formatAddCents } from '@/utils/money';

interface OptionPeekRowProps {
  option: MenuOption;
  selected: boolean;
  onToggle: () => void;
}

export function OptionPeekRow({ option, selected, onToggle }: OptionPeekRowProps) {
  const guide = useGuide(option.code);

  return (
    <PeekRow guide={guide} resetKey={option.code} radius={Radii.lg} elevated={false}>
      <SelectableRow
        icon={option.icon}
        label={option.name}
        priceLabel={option.priceCents > 0 ? formatAddCents(option.priceCents) : undefined}
        selected={selected}
        onToggle={onToggle}
        testID={`option-${option.code}`}
      />
    </PeekRow>
  );
}
