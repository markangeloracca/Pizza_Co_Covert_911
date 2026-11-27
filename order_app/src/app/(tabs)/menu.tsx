import { FlashList } from '@shopify/flash-list';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brand, Button, Icon, SectionLabel } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { MenuItemCard } from '@/features/menu/MenuItemCard';
import {
  TourHint,
  useFirstGuided,
  useTourProgress,
  useTourRunner,
  useTourStep,
  useTourStore,
} from '@/features/tour';
import { useTheme } from '@/hooks/use-theme';
import { useEnsureCodebook } from '@/store/codebook';
import { useMenuItems, useMenuStore } from '@/store/menu';
import { useSessionStore } from '@/store/session';

export default function MenuScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useSessionStore((s) => s.user);

  const allItems = useMenuItems();
  const status = useMenuStore((s) => s.status);
  const error = useMenuStore((s) => s.error);
  const load = useMenuStore((s) => s.load);

  const [query, setQuery] = useState('');

  // Guide lines for swipe-to-peek; silent if it fails.
  useEnsureCodebook();

  // First-run walkthrough. Waits for a painted list so no hint points at a
  // spinner, and highlights whichever item the codebook actually gave a note
  // for — if it gave none, `guidedId` is undefined and no card is ringed.
  const itemIds = useMemo(() => allItems.map((m) => m.id), [allItems]);
  const guidedId = useFirstGuided(itemIds);
  useTourRunner('menu', allItems.length > 0);
  const step = useTourStep('menu');
  const { index, total } = useTourProgress('menu');
  const signal = useTourStore((s) => s.signal);
  const advance = useTourStore((s) => s.advance);
  const stopTour = useTourStore((s) => s.stop);

  // Fetch once on mount; abort if we leave before it resolves.
  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  // Derived, not stored (react-state-minimize).
  const normalized = query.trim().toLowerCase();
  const items = normalized
    ? allItems.filter((m) => m.name.toLowerCase().includes(normalized))
    : allItems;

  const openItem = (id: string) => {
    signal('item-opened');
    router.push({ pathname: '/item/[id]', params: { id } });
  };

  const peekOpened = () => signal('peek-opened');

  // First load with nothing to show yet → full-screen states.
  const firstLoad = allItems.length === 0;
  if (firstLoad && status === 'loading') {
    return (
      <View
        style={[styles.center, { backgroundColor: theme.background, paddingTop: insets.top }]}
      >
        <ActivityIndicator color={theme.accent} />
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>
          Loading the menu…
        </Text>
      </View>
    );
  }
  if (firstLoad && status === 'error') {
    return (
      <View
        style={[styles.center, { backgroundColor: theme.background, paddingTop: insets.top }]}
      >
        <Icon name="wifi.exclamationmark" size={40} color="muted" />
        <Text style={[styles.centerText, { color: theme.textSecondary }]}>
          {error ?? "We couldn't load the menu."}
        </Text>
        <Button onPress={() => load()}>
          <Button.Text>Try Again</Button.Text>
        </Button>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <FlashList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <MenuItemCard
            item={item}
            onOpen={openItem}
            onPeekOpen={peekOpened}
            highlighted={step?.id === 'peek-card' && item.id === guidedId}
          />
        )}
        refreshing={status === 'loading'}
        onRefresh={() => load()}
        contentContainerStyle={{
          paddingTop: insets.top + Spacing.two,
          paddingHorizontal: Spacing.four,
          paddingBottom: insets.bottom + Spacing.six,
        }}
        ListHeaderComponent={
          <View style={styles.header}>
            <View style={styles.topRow}>
              <Brand />
              <View style={[styles.avatar, { backgroundColor: theme.accentSoft }]}>
                <Text style={[styles.avatarText, { color: theme.accent }]}>
                  {(user?.name ?? 'Guest').charAt(0).toUpperCase()}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.search,
                { backgroundColor: theme.backgroundElement, borderColor: theme.border },
              ]}
            >
              <Icon name="magnifyingglass" size={18} color="muted" />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder="Search pizzas, flavors…"
                testID="menu-search"
                placeholderTextColor={theme.muted}
                style={[styles.searchInput, { color: theme.text }]}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
              />
            </View>

            <Text style={[styles.sectionTitle, { color: theme.text }]}>
              Today&apos;s Menu
            </Text>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: theme.accentSoft }]}>
              <Icon name="magnifyingglass" size={28} color="accent" />
            </View>
            <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
              {normalized ? `No pizzas match “${query}”.` : 'The menu is empty right now.'}
            </Text>
          </View>
        }
        ListFooterComponent={
          items.length > 0 ? (
            <View style={styles.footer}>
              <SectionLabel>FRESH FROM THE OVEN</SectionLabel>
            </View>
          ) : null
        }
      />

      {step ? (
        <TourHint
          step={step}
          index={index}
          total={total}
          onAdvance={step.gate === 'hard' ? undefined : advance}
          onDismiss={stopTour}
          topInset={insets.top + Spacing.two}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { gap: Spacing.three, marginBottom: Spacing.three },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 17, fontWeight: '800' },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    paddingHorizontal: Spacing.three,
  },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16 },
  sectionTitle: { fontSize: 22, fontWeight: '800' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.six,
  },
  centerText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  empty: { alignItems: 'center', gap: Spacing.three, paddingVertical: Spacing.six },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: { fontSize: 15, fontWeight: '600', textAlign: 'center' },
  footer: { paddingVertical: Spacing.four },
});
