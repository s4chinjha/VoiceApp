import React from 'react';
import {ActivityIndicator, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {colors, fontSize} from '../theme/theme';

type Props = {
  active: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
  label: string;
};

/**
 * The one round control on the screen, the same shape as the first version of
 * this app: a blue circle that turns red while the microphone is open.
 */
export function MicrophoneButton({
  active,
  busy = false,
  disabled = false,
  onPress,
  label,
}: Props) {
  return (
    <View style={styles.wrapper}>
      <TouchableOpacity
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{disabled: disabled || busy, busy}}
        onPress={onPress}
        disabled={disabled || busy}
        activeOpacity={0.8}
        style={[
          styles.button,
          active && styles.buttonActive,
          (disabled || busy) && styles.buttonDisabled,
        ]}>
        {busy ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <Text style={styles.label}>{label}</Text>
        )}
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  button: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonActive: {
    backgroundColor: colors.danger,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  label: {
    color: colors.white,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
});
