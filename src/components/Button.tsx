import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';

type Props = {
  label: string;
  onPress: () => void;
  variant?: Variant;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  leading?: string;
};

/**
 * Four flat variants. Primary is the one action worth colour; everything else
 * is grey or plain text so a screen never looks busy.
 */
export function Button({
  label,
  onPress,
  variant = 'secondary',
  disabled = false,
  loading = false,
  style,
  leading,
}: Props) {
  const isDisabled = disabled || loading;
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{disabled: isDisabled}}
      style={[styles.base, styles[variant], isDisabled && styles.disabled, style]}
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.7}>
      {loading ? (
        <ActivityIndicator size="small" color={variant === 'primary' ? colors.white : colors.text} />
      ) : (
        <Text style={[styles.label, labelStyles[variant]]} numberOfLines={1}>
          {leading ? `${leading}  ${label}` : label}
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  base: {
    minHeight: 44,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primary: {
    backgroundColor: colors.primary,
  },
  secondary: {
    backgroundColor: colors.surfaceRaised,
  },
  ghost: {
    backgroundColor: 'transparent',
    minHeight: 36,
    paddingHorizontal: spacing.sm,
  },
  danger: {
    backgroundColor: 'transparent',
    minHeight: 36,
    paddingHorizontal: spacing.sm,
  },
  disabled: {
    opacity: 0.4,
  },
  label: {
    fontSize: fontSize.md,
  },
});

const labelStyles = StyleSheet.create({
  primary: {color: colors.white, fontWeight: '600'},
  secondary: {color: colors.text},
  ghost: {color: colors.primary, fontWeight: '500'},
  danger: {color: colors.danger, fontWeight: '500'},
});
