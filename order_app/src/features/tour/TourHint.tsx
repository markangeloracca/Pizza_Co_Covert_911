/**
 * The walkthrough's one piece of chrome: a small card docked below the status
 * bar on the screen it belongs to.
 *
 * Top, not bottom. A bottom dock has to clear the floating tab bar, whose
 * height no JS API reports under `NativeTabs`, so it can only be guessed —
 * and a guess that is 20pt short hides the hint behind glass. The top edge
 * needs no guess, and it is where the eye already is on arrival.
 *
 * Why a docked card and not the usual dimmed spotlight: a spotlight has to
 * measure a row that lives inside a scrolling, recycling list, and a dark
 * overlay pointing at one pizza is the most memorable thing on the screen.
 * This reads as an ordinary app tip and needs no coordinates at all — the row
 * it refers to highlights itself (covertness).
 *
 * Dismiss is always offered, including on a hard gate, so the walkthrough can
 * never trap anyone who does not want it.
 */

import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp, FadeOutUp, ReduceMotion } from 'react-native-reanimated';

import { Icon } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import type { TourStep } from './tourSteps';

interface TourHintProps {
  step: TourStep;
  index: number;
  total: number;
  /** Move on without doing the thing. Absent on a hard gate. */
  onAdvance?: () => void;
  onDismiss: () => void;
  /** Clear of the status bar, or of whatever header the screen has. */
  topInset: number;
}

export function TourHint({
  step,
  index,
  total,
  onAdvance,
  onDismiss,
  topInset,
}: TourHintProps) {
  const theme = useTheme();
  const isButton = step.advanceOn === 'continue';

  return (
    <Animated.View
      entering={FadeInUp.duration(220).reduceMotion(ReduceMotion.System)}
      exiting={FadeOutUp.duration(140).reduceMotion(ReduceMotion.System)}
      style={[styles.dock, { top: topInset }]}
      pointerEvents="box-none"
    >
      <View
        accessible
        accessibilityLiveRegion="polite"
        style={[styles.card, { backgroundColor: theme.card, borderColor: theme.border }]}
      >
        <View style={styles.head}>
          <View style={styles.dots}>
            {Array.from({ length: total }, (_, i) => (
              <View
                key={i}
                style={[
                  styles.dot,
                  { backgroundColor: i === index ? theme.accent : theme.border },
                ]}
              />
            ))}
          </View>
          <Pressable
            onPress={onDismiss}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Dismiss tips"
            testID="tour-dismiss"
          >
            <Icon name="xmark" size={14} color="muted" />
          </Pressable>
        </View>

        <Text style={[styles.text, { color: theme.text }]}>{step.text}</Text>

        {onAdvance ? (
          <Pressable
            onPress={onAdvance}
            accessibilityRole="button"
            testID="tour-advance"
            style={[
              styles.action,
              isButton && { backgroundColor: theme.accentSoft },
            ]}
          >
            <Text
              style={[
                styles.actionText,
                { color: isButton ? theme.accent : theme.textSecondary },
              ]}
            >
              {isButton ? 'Continue' : 'Skip this tip'}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    left: Spacing.four,
    right: Spacing.four,
  },
  card: {
    gap: Spacing.two,
    padding: Spacing.three,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0 8px 24px rgba(17, 24, 39, 0.14)',
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dots: { flexDirection: 'row', gap: Spacing.half + 2 },
  dot: { width: 6, height: 6, borderRadius: Radii.pill },
  text: { fontSize: 14, fontWeight: '600', lineHeight: 19 },
  action: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one + 2,
    paddingHorizontal: Spacing.two + 2,
    borderRadius: Radii.sm,
    borderCurve: 'continuous',
  },
  actionText: { fontSize: 13, fontWeight: '700' },
});
