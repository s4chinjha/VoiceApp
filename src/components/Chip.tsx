import React from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Props = {
  label: string;
  positive?: boolean;
  muted?: boolean;
};

/** Small capability badge, e.g. "On-device", "Network", "Installed". */
export function Chip({label, positive = false, muted = false}: Props) {
  return (
    <View
      style={[
        styles.chip,
        positive && styles.positive,
        muted && styles.muted,
      ]}>
      <Text
        style={[
          styles.label,
          positive && styles.positiveLabel,
          muted && styles.mutedLabel,
        ]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.border,
  },
  positive: {
    backgroundColor: colors.accentSoft,
    borderColor: 'rgba(61, 220, 151, 0.35)',
  },
  muted: {
    backgroundColor: 'transparent',
  },
  label: {
    fontSize: fontSize.xs,
    color: colors.textMuted,
    fontWeight: '600',
  },
  positiveLabel: {
    color: colors.accent,
  },
  mutedLabel: {
    color: colors.textDim,
  },
});
