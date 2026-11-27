/**
 * PeekRow — a discreet swipe-to-peek wrapper.
 *
 * Drag a surface to the left and a short guide line slides in behind it;
 * release and it springs open, then closes itself again after a few seconds.
 * Tapping while open closes it instead of activating what is underneath, so a
 * peek can never turn into an accidental selection.
 *
 * Why a pan gesture and not a button: the affordance stays quiet. There is no
 * label, no badge and no row of its own — just a faint chevron at the trailing
 * edge that fades out as you pull. Someone who needs the hint finds it; the
 * storefront still reads as an ordinary food app (covertness).
 *
 * The wrapper authors no text. It renders whatever `guide` it is handed, and
 * renders nothing at all when that is absent.
 *
 * Only `transform` and `opacity` are animated, entirely on the UI thread
 * (animation-gpu-properties), so this stays smooth inside a recycling list.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { Icon } from './Icon';

/** How far a card travels, and therefore how wide its note may be. */
const DEFAULT_PEEK_WIDTH = 164;
/** How many lines a card's note may run to before it is truncated. */
const DEFAULT_NOTE_LINES = 4;
/** Past this fraction of the travel, releasing snaps open rather than back. */
const OPEN_FRACTION = 0.38;
/** The chevron has faded out by this fraction of the travel. */
const GRIP_FADE_FRACTION = 0.35;
/** A flick this fast decides the direction regardless of distance (px/s). */
const FLICK_VELOCITY = 450;
/** A peek is transient: it hides itself again. */
const AUTO_CLOSE_MS = 4500;
/** Horizontal travel before the pan takes over from the enclosing scroll. */
const ACTIVATE_X = 14;
/** Vertical travel that hands the gesture back to the scroll. */
const FAIL_Y = 14;

const SPRING = { damping: 24, stiffness: 260, mass: 0.6 } as const;

const ELEVATION = '0 6px 20px rgba(17, 24, 39, 0.08)';

interface PeekRowProps {
  /** The line to reveal. When absent, children render plainly with no gesture. */
  guide?: string;
  /** Changing this closes the row — pass the item code so recycling resets it. */
  resetKey?: string;
  /** Match the wrapped surface's corner radius. Defaults to a Card's. */
  radius?: number;
  /**
   * Carry the wrapped surface's shadow. `overflow: hidden` here clips children
   * but not this view's own shadow, so an elevated surface should be passed
   * `elevated={false}` and let the wrapper draw the lift instead.
   */
  elevated?: boolean;
  /**
   * How far the surface slides, and so how wide the note is. A short surface
   * fits fewer lines, so it has to buy the same text back in width.
   */
  peekWidth?: number;
  /** Lines the note may run to. Must fit the wrapped surface's height. */
  noteLines?: number;
  /** Called once each time a peek springs open. */
  onPeekOpen?: () => void;
  /** Draw a quiet ring, for when something is pointing this row out. */
  highlighted?: boolean;
  style?: ViewStyle;
  children: React.ReactNode;
}

export function PeekRow({
  guide,
  resetKey,
  radius = Radii.xl,
  elevated = true,
  peekWidth = DEFAULT_PEEK_WIDTH,
  noteLines = DEFAULT_NOTE_LINES,
  onPeekOpen,
  highlighted = false,
  style,
  children,
}: PeekRowProps) {
  const theme = useTheme();
  const translateX = useSharedValue(0);
  // Held in a ref so a caller passing a fresh closure each render cannot
  // re-fire the open notification below.
  const onPeekOpenRef = useRef(onPeekOpen);
  const startX = useSharedValue(0);
  const [open, setOpen] = useState(false);
  const close = useCallback(() => {
    setOpen(false);
    translateX.set(withSpring(0, SPRING));
  }, [translateX]);

  // Recycled onto a different item → start closed. This is React's documented
  // "adjust state during render" pattern rather than an effect: resetting in an
  // effect would paint one frame still carrying the previous item's open state.
  const [renderedFor, setRenderedFor] = useState(resetKey);
  if (resetKey !== renderedFor) {
    setRenderedFor(resetKey);
    setOpen(false);
    translateX.set(0);
  }

  useEffect(() => {
    onPeekOpenRef.current = onPeekOpen;
  }, [onPeekOpen]);

  useEffect(() => {
    if (open) onPeekOpenRef.current?.();
  }, [open]);

  // Auto-close after a pause. The cleanup covers closing early, being recycled
  // onto another item, and unmounting mid-peek, so no timer is left behind.
  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(close, AUTO_CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open, close]);

  const pan = Gesture.Pan()
    .enabled(Boolean(guide))
    .activeOffsetX([-ACTIVATE_X, ACTIVATE_X])
    .failOffsetY([-FAIL_Y, FAIL_Y])
    .onBegin(() => {
      startX.set(translateX.get());
    })
    .onUpdate((e) => {
      // Left-only, and never past the note's width.
      const next = startX.get() + e.translationX;
      translateX.set(Math.min(0, Math.max(-peekWidth, next)));
    })
    .onEnd((e) => {
      const isOpen =
        e.velocityX < -FLICK_VELOCITY
          ? true
          : e.velocityX > FLICK_VELOCITY
            ? false
            : -translateX.get() > peekWidth * OPEN_FRACTION;
      translateX.set(withSpring(isOpen ? -peekWidth : 0, SPRING));
      runOnJS(setOpen)(isOpen);
    });

  const surfaceStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.get() }],
  }));

  // The note fades and slides the last few pixels in, so it reads as revealed
  // rather than parked behind the surface.
  const noteStyle = useAnimatedStyle(() => {
    const progress = Math.min(1, -translateX.get() / peekWidth);
    return {
      opacity: progress,
      transform: [{ translateX: (1 - progress) * 20 }],
    };
  });

  // The hint-of-a-hint: visible at rest, gone the moment you pull.
  const gripStyle = useAnimatedStyle(() => ({
    opacity: 0.3 * (1 - Math.min(1, -translateX.get() / (peekWidth * GRIP_FADE_FRACTION))),
  }));

  const wrapStyle: ViewStyle = {
    borderRadius: radius,
    ...(elevated ? { boxShadow: ELEVATION } : null),
    ...(highlighted ? { borderWidth: 2, borderColor: theme.accent } : null),
  };

  if (!guide) return <View style={[styles.wrap, wrapStyle, style]}>{children}</View>;

  return (
    <View style={[styles.wrap, wrapStyle, style]}>
      {/* Behind the surface; the surface's own background hides it at rest. */}
      <View style={[styles.noteLayer, { width: peekWidth }]} pointerEvents="none">
        <Animated.View
          style={[
            styles.note,
            noteStyle,
            { backgroundColor: theme.accentSoft, borderColor: theme.border },
          ]}
        >
          <Icon name="info.circle.fill" size={14} color="accent" />
          <Text style={[styles.noteText, { color: theme.accent }]} numberOfLines={noteLines}>
            {guide}
          </Text>
        </Animated.View>
      </View>

      <GestureDetector gesture={pan}>
        <Animated.View style={surfaceStyle}>
          {children}

          <Animated.View style={[styles.grip, gripStyle]} pointerEvents="none">
            <Icon name="chevron.compact.left" size={18} color="muted" weight="regular" />
          </Animated.View>

          {/* While open, a tap closes the note instead of selecting. */}
          {open ? (
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel="Hide note"
            />
          ) : null}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  // Clips the surface as it travels left so it never overhangs the gutter.
  wrap: { overflow: 'hidden', borderCurve: 'continuous' },
  noteLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    alignItems: 'stretch',
    justifyContent: 'center',
    paddingVertical: Spacing.one,
    paddingRight: Spacing.two,
  },
  note: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.md,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  noteText: { flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 17 },
  grip: {
    position: 'absolute',
    right: 2,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
});
