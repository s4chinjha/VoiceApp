import React, {useMemo, useState} from 'react';
import {ActivityIndicator, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';
import {OptionSheet, type SheetOption} from './OptionSheet';

type Props = {
  label: string;
  value: string;
  options: SheetOption[];
  onChange: (value: string) => void;
  loading?: boolean;
  onRefresh?: () => void;
  disabled?: boolean;
  note?: string;
  placeholder?: string;
  sheetTitle?: string;
  emptyMessage?: string;
  trailingAction?: {
    label: string;
    onPress: (value: string) => void;
    activeValue?: string | null;
  };
};

/**
 * A form row that shows the current choice and opens a searchable bottom
 * sheet. The sheet content always comes from Android, never from a hardcoded
 * list, so "no options" is a real, explainable state.
 */
export function SelectField({
  label,
  value,
  options,
  onChange,
  loading = false,
  onRefresh,
  disabled = false,
  note,
  placeholder = 'Select',
  sheetTitle,
  emptyMessage = 'Android reported no options for this list.',
  trailingAction,
}: Props) {
  const [open, setOpen] = useState(false);

  const selected = useMemo(
    () => options.find(option => option.value === value),
    [options, value],
  );

  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity
        style={[styles.field, disabled && styles.disabled]}
        onPress={() => setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}>
        <View style={styles.fieldText}>
          <Text style={[styles.value, !selected && styles.placeholder]} numberOfLines={1}>
            {selected?.label ?? placeholder}
          </Text>
          {selected?.sublabel ? (
            <Text style={styles.sublabel} numberOfLines={1}>
              {selected.sublabel}
            </Text>
          ) : null}
        </View>
        {loading ? (
          <ActivityIndicator size="small" color={colors.textMuted} />
        ) : (
          <Text style={styles.chevron}>▾</Text>
        )}
      </TouchableOpacity>

      <OptionSheet
        visible={open}
        title={sheetTitle ?? label}
        note={note}
        options={options}
        selectedValue={value}
        onSelect={next => {
          setOpen(false);
          onChange(next);
        }}
        onClose={() => setOpen(false)}
        loading={loading}
        onRefresh={onRefresh}
        emptyMessage={emptyMessage}
        trailingAction={trailingAction}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    minHeight: 52,
  },
  disabled: {
    opacity: 0.45,
  },
  fieldText: {
    flex: 1,
    gap: 2,
  },
  value: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  placeholder: {
    color: colors.textDim,
    fontWeight: '400',
  },
  sublabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  chevron: {
    color: colors.textMuted,
    fontSize: fontSize.md,
  },
});
