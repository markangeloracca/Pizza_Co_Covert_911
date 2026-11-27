import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authService } from '@/api';
import { ApiError } from '@/api/http/httpClient';
import { Brand, Button, TextField } from '@/components/ui';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { useSessionStore } from '@/store/session';

export default function SignIn() {
  const theme = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const signIn = useSessionStore((s) => s.signIn);
  const expired = useSessionStore((s) => s.endedReason === 'expired');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = username.trim().length > 0 && password.length > 0 && !loading;

  const handleSignIn = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError(null);
    try {
      const session = await authService.signIn({
        username: username.trim(),
        password,
      });
      signIn(session);
      router.replace('/verify-identity');
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'We could not sign you in. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.flex, { backgroundColor: theme.background }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + Spacing.six, paddingBottom: insets.bottom + Spacing.four },
        ]}
      >
        <Brand />
        <View style={styles.heading}>
          <Text style={[styles.title, { color: theme.text }]}>Welcome back</Text>
          <Text style={[styles.subtitle, { color: theme.textSecondary }]}>
            {expired
              ? 'Your session has ended. Sign in again to pick up where you left off.'
              : 'Sign in to start your order.'}
          </Text>
        </View>

        <View style={styles.form}>
          <TextField
            label="Username"
            testID="sign-in-username"
            value={username}
            onChangeText={setUsername}
            placeholder="your username"
            autoCapitalize="none"
            autoComplete="username"
            autoCorrect={false}
          />
          <TextField
            label="Password"
            testID="sign-in-password"
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            secureTextEntry
            autoCapitalize="none"
          />
          {error ? (
            <Text testID="sign-in-error" style={[styles.error, { color: theme.danger }]}>
              {error}
            </Text>
          ) : null}
          <Button
            fullWidth
            loading={loading}
            disabled={!canSubmit}
            onPress={handleSignIn}
            testID="sign-in-submit"
          >
            <Button.Text>Sign In</Button.Text>
          </Button>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
    paddingHorizontal: Spacing.four,
    gap: Spacing.five,
  },
  heading: { gap: Spacing.one },
  title: { fontSize: 30, fontWeight: '800' },
  subtitle: { fontSize: 16, fontWeight: '500' },
  form: { gap: Spacing.three },
  error: { fontSize: 14, fontWeight: '600' },
});
