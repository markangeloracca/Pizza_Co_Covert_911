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

/**
 * An option row is one glyph tile tall (68px), which leaves room for three
 * lines of note rather than a card's four. The longest guide lines run past
 * what three lines of the default width can hold, so the row trades travel
 * for text: it slides further, and the note is correspondingly wider.
 */
const OPTION_PEEK_WIDTH = 224;
const OPTION_NOTE_LINES = 3;

interface OptionPeekRowProps {
  option: MenuOption;
  selected: boolean;
  onToggle: () => void;
  /** Called when this row's note is peeked. */
  onPeekOpen?: () => void;
  /** Ring this row, for when a hint is referring to it. */
  highlighted?: boolean;
}

export function OptionPeekRow({
  option,
  selected,
  onToggle,
  onPeekOpen,
  highlighted,
}: OptionPeekRowProps) {
  const guide = useGuide(option.code);

  return (
    <PeekRow
      guide={guide}
      resetKey={option.code}
      radius={Radii.lg}
      elevated={false}
      peekWidth={OPTION_PEEK_WIDTH}
      noteLines={OPTION_NOTE_LINES}
      onPeekOpen={onPeekOpen}
      highlighted={highlighted}
    >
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
