import React from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import type {LanguageMode, LanguageOption} from '../utils/language';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Props = {
  options: ReadonlyArray<LanguageOption>;
  value: LanguageMode;
  onChange: (mode: LanguageMode) => void;
  note?: string;
};

/**
 * Small row of language chips. `Auto` only appears where the recogniser can
 * detect the language itself, so the row never offers a mode that cannot work.
 */
export function LanguageChips({options, value, onChange, note}: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.chips}>
        {options.map(option => {
          const selected = option.mode === value;
          return (
            <Pressable
              key={option.mode}
              accessibilityRole="button"
              accessibilityState={{selected}}
              accessibilityLabel={
                option.detail
                  ? `${option.label}, ${option.detail}`
                  : option.label
              }
              onPress={() => onChange(option.mode)}
              style={({pressed}) => [
                styles.chip,
                selected && styles.chipSelected,
                pressed && styles.chipPressed,
              ]}>
              <Text style={[styles.chipLabel, selected && styles.chipLabelSelected]}>
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: spacing.xs,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipPressed: {
    opacity: 0.7,
  },
  chipLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
  chipLabelSelected: {
    color: colors.primary,
    fontWeight: '600',
  },
  note: {
    color: colors.textDim,
    fontSize: fontSize.xs,
  },
});
