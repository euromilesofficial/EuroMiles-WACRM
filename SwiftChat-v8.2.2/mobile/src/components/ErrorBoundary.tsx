/**
 * Root-level error boundary. Catches render errors so the app never
 * white-screens in production; ships a Retry action that resets state.
 */
import React, { Component, type ReactNode } from 'react';
import { Appearance, View, Pressable, StyleSheet } from 'react-native';
import { Text } from '@/components/AppText';
import { controlHeight, palette, paletteDark, radius } from '@/theme/tokens';

type Props = { children: ReactNode; onReset?: () => void };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (__DEV__) console.error('[ErrorBoundary]', error, info.componentStack);
  }

  reset = () => {
    this.setState({ error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.error) {
      const p = Appearance.getColorScheme() === 'dark' ? paletteDark : palette;
      return (
        <View style={[styles.root, { backgroundColor: p.background }]} accessibilityLiveRegion="assertive">
          <View style={[styles.card, { backgroundColor: p.card, borderColor: p.border }]}>
            <Text style={[styles.title, { color: p.foreground }]}>Something went wrong</Text>
            <Text style={[styles.body, { color: p.mutedFg }]}>
              {this.state.error.message || 'Unexpected error. Please try again.'}
            </Text>
            <Pressable
              onPress={this.reset}
              style={[styles.btn, { backgroundColor: p.primary }]}
              accessibilityRole="button"
              accessibilityLabel="Try again"
            >
              <Text style={[styles.btnText, { color: p.primaryFg }]}>Try again</Text>
            </Pressable>
          </View>
        </View>
      );
    }
    return this.props.children;
  }
}

const styles = StyleSheet.create({
  root: { flex: 1, padding: 24, justifyContent: 'center' },
  card: { borderWidth: 1, borderRadius: radius.lg, padding: 20 },
  title: { fontSize: 20, fontWeight: '600', marginBottom: 8 },
  body: { fontSize: 14, lineHeight: 20, marginBottom: 20 },
  btn: {
    minHeight: controlHeight,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  btnText: { fontSize: 15, fontWeight: '600' },
});
