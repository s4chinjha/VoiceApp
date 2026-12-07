import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

export type Tone = 'neutral' | 'active' | 'success' | 'warning' | 'error';

const toneColors: Record<Tone, {dot: string; text: string; background: string}> = {
  neutral: {dot: colors.textDim, text: colors.textMuted, background: colors.surfaceRaised},
  active: {dot: colors.primary, text: colors.primary, background: colors.primarySoft},
  success: {dot: colors.accent, text: colors.accent, background: colors.accentSoft},
  warning: {dot: colors.warning, text: colors.warning, background: colors.warningSoft},
  error: {dot: colors.danger, text: colors.danger, background: colors.dangerSoft},
};

type Props = {
  label: string;
  tone?: Tone;
  pulse?: boolean;
};

export function StatusPill({label, tone = 'neutral', pulse = false}: Props) {
  const palette = toneColors[tone];
  return (
    <View style={[styles.pill, {backgroundColor: palette.background}]}>
      <View style={[styles.dot, {backgroundColor: palette.dot}]}>
        {pulse ? <View style={[styles.pulse, {borderColor: palette.dot}]} /> : null}
      </View>
      <Text style={[styles.label, {color: palette.text}]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  pulse: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    left: -4,
    top: -4,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
});
