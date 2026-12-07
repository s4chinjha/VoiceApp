import React from 'react';
import {StyleSheet, Switch, Text, View} from 'react-native';
import {colors, fontSize, spacing} from '../theme/theme';

type Props = {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

export function ToggleRow({
  label,
  description,
  value,
  onValueChange,
  disabled = false,
}: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.textColumn}>
        <Text style={[styles.label, disabled && styles.dim]}>{label}</Text>
        {description ? (
          <Text style={[styles.description, disabled && styles.dim]}>{description}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{false: colors.surfaceSunken, true: colors.primaryDark}}
        thumbColor={value ? colors.primary : colors.textDim}
        ios_backgroundColor={colors.surfaceSunken}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  textColumn: {
    flex: 1,
    gap: 2,
  },
  label: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '500',
  },
  description: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 18,
  },
  dim: {
    opacity: 0.45,
  },
});
