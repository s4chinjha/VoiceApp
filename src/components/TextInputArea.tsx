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
      {actions.length > 0 ? (
        <View style={styles.actionBar}>
          {actions.map(action => (
            <TouchableOpacity
              key={action.label}
              onPress={action.onPress}
              disabled={action.disabled}
              style={[styles.action, action.disabled && styles.actionDisabled]}
              accessibilityRole="button">
              <Text style={styles.actionText}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textDim}
        editable={editable}
        multiline
        textAlignVertical="top"
        maxLength={maxLength}
        style={[styles.input, {minHeight}, !editable && styles.readOnly]}
      />

      <View style={styles.footerRow}>
        <View style={styles.footerSlot}>{footer}</View>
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
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  actionBar: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.sm,
  },
  action: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
  },
  actionDisabled: {
    opacity: 0.4,
  },
  actionText: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  input: {
    color: colors.text,
    fontSize: fontSize.md,
    lineHeight: 22,
    padding: 0,
  },
  readOnly: {
    color: colors.text,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  footerSlot: {
    flex: 1,
  },
  counter: {
    color: colors.textDim,
    fontSize: fontSize.xs,
  },
});
