import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors, fontSize, spacing} from '../theme/theme';

export type Tone = 'neutral' | 'active' | 'success' | 'warning' | 'error';

const toneColors: Record<Tone, {dot: string; text: string}> = {
  neutral: {dot: colors.borderStrong, text: colors.textMuted},
  active: {dot: colors.primary, text: colors.primary},
  success: {dot: colors.accent, text: colors.accent},
  warning: {dot: colors.warning, text: colors.warning},
  error: {dot: colors.danger, text: colors.danger},
};

type Props = {
  label: string;
  tone?: Tone;
  pulse?: boolean;
};

/** A dot and a word. No pill, no fill. */
export function StatusPill({label, tone = 'neutral'}: Props) {
  const palette = toneColors[tone];
  return (
    <View style={styles.row}>
      <View style={[styles.dot, {backgroundColor: palette.dot}]} />
      <Text style={[styles.label, {color: palette.text}]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
});
