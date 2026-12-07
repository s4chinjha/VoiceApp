import React from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Action = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

type Props = {
  value: string;
  onChangeText?: (value: string) => void;
  placeholder?: string;
  editable?: boolean;
  minHeight?: number;
  actions?: Action[];
  maxLength?: number;
  style?: StyleProp<ViewStyle>;
  footer?: React.ReactNode;
};

/** A plain grey input box, the same surface as the transcript. */
export function TextInputArea({
  value,
  onChangeText,
  placeholder,
  editable = true,
  minHeight = 160,
  actions = [],
  maxLength,
  style,
  footer,
}: Props) {
  return (
    <View style={[styles.wrapper, style]}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textDim}
        editable={editable}
        multiline
        textAlignVertical="top"
        maxLength={maxLength}
        style={[styles.input, {minHeight}]}
      />

      {footer}

      <View style={styles.footerRow}>
        <View style={styles.actionBar}>
          {actions.map(action => (
            <TouchableOpacity
              key={action.label}
              onPress={action.onPress}
              disabled={action.disabled}
              accessibilityRole="button"
              style={action.disabled && styles.actionDisabled}>
              <Text style={styles.actionText}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        {maxLength ? (
          <Text style={styles.counter}>
            {value.length}/{maxLength}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    lineHeight: 22,
    padding: 0,
  },
  actionBar: {
    flexDirection: 'row',
    gap: spacing.lg,
  },
  actionDisabled: {
    opacity: 0.4,
  },
  actionText: {
    color: colors.primary,
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  counter: {
    color: colors.textDim,
    fontSize: fontSize.xs,
  },
});
