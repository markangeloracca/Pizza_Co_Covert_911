import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, Card, Icon, type IconName } from '@/components/ui';
import { Radii, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSessionStore } from '@/store/session';

const ROWS: { icon: IconName; label: string; route?: '/orders' }[] = [
  { icon: 'mappin.and.ellipse', label: 'Delivery addresses' },
  { icon: 'creditcard.fill', label: 'Payment methods' },
  { icon: 'clock.arrow.circlepath', label: 'Order history', route: '/orders' },
  { icon: 'bell.fill', label: 'Notifications' },
  { icon: 'questionmark.circle.fill', label: 'Help & support' },
];

export default function AccountScreen() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const user = useSessionStore((s) => s.user);
  const stage = useSessionStore((s) => s.stage);
  const signOut = useSessionStore((s) => s.signOut);

  const handleSignOut = () => {
    signOut();
    router.replace('/welcome');
  };

  return (
    <ScrollView
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={{
        paddingTop: insets.top + Spacing.four,
        paddingHorizontal: Spacing.four,
        paddingBottom: insets.bottom + Spacing.six,
        gap: Spacing.four,
      }}
    >
      <Text style={[styles.title, { color: theme.text }]}>Account</Text>

      <Card padded style={styles.profile}>
        <View style={[styles.avatar, { backgroundColor: theme.accentSoft }]}>
          <Text style={[styles.avatarText, { color: theme.accent }]}>
            {(user?.name ?? 'G').charAt(0).toUpperCase()}
          </Text>
        </View>
        <View style={styles.profileInfo}>
          <Text style={[styles.name, { color: theme.text }]}>
            {user?.name ?? 'Guest'}
          </Text>
          <Text style={[styles.email, { color: theme.textSecondary }]}>
            {user?.email ?? 'Not signed in'}
          </Text>
          {stage === 'verified' ? (
            <View style={[styles.verified, { backgroundColor: theme.accentSoft }]}>
              <Icon name="checkmark.seal.fill" size={13} color="success" />
              <Text style={[styles.verifiedText, { color: theme.success }]}>
                Identity verified
              </Text>
            </View>
          ) : null}
        </View>
      </Card>

      <Card>
        {ROWS.map((row, i) => (
          <Pressable
            key={row.label}
            testID={row.route ? 'account-order-history' : undefined}
            accessibilityRole="button"
            onPress={row.route ? () => router.push(row.route!) : undefined}
            style={({ pressed }) => [
              styles.row,
              {
                borderTopColor: theme.border,
                borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
                backgroundColor: pressed ? theme.backgroundElement : 'transparent',
              },
            ]}
          >
            <View style={[styles.rowIcon, { backgroundColor: theme.accentSoft }]}>
              <Icon name={row.icon} size={17} color="accent" />
            </View>
            <Text style={[styles.rowLabel, { color: theme.text }]}>{row.label}</Text>
            <Icon name="chevron.right" size={14} color="muted" />
          </Pressable>
        ))}
      </Card>

      {user ? (
        <Button variant="secondary" onPress={handleSignOut} testID="account-sign-out">
          <Button.Text>Sign Out</Button.Text>
        </Button>
      ) : (
        <Button variant="secondary" onPress={() => router.replace('/sign-in')}>
          <Button.Text>Sign In</Button.Text>
        </Button>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 28, fontWeight: '800' },
  profile: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 24, fontWeight: '800' },
  profileInfo: { flex: 1, gap: 3 },
  name: { fontSize: 19, fontWeight: '800' },
  email: { fontSize: 14, fontWeight: '500' },
  verified: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.two,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    marginTop: 4,
  },
  verifiedText: { fontSize: 12, fontWeight: '700' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: 14,
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '600' },
});
