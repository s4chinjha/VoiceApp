import React, {useEffect, useRef} from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Props = {
  active: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
  label: string;
};

export function MicrophoneButton({active, busy = false, disabled = false, onPress, label}: Props) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!active) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1600,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [active, pulse]);

  const ringOne = {
    transform: [
      {
        scale: pulse.interpolate({inputRange: [0, 1], outputRange: [1, 1.6]}),
      },
    ],
    opacity: pulse.interpolate({inputRange: [0, 0.6, 1], outputRange: [0.45, 0.12, 0]}),
  };

  const ringTwo = {
    transform: [
      {
        scale: pulse.interpolate({inputRange: [0, 1], outputRange: [1, 2.1]}),
      },
    ],
    opacity: pulse.interpolate({inputRange: [0, 0.7, 1], outputRange: [0.25, 0.06, 0]}),
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.buttonArea}>
        {active ? (
          <>
            <Animated.View style={[styles.ring, ringOne]} />
            <Animated.View style={[styles.ring, ringTwo]} />
          </>
        ) : null}
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={label}
          accessibilityState={{disabled: disabled || busy, busy}}
          onPress={onPress}
          disabled={disabled || busy}
          activeOpacity={0.85}
          style={[
            styles.button,
            active && styles.buttonActive,
            (disabled || busy) && styles.buttonDisabled,
          ]}>
          {busy ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.icon}>{active ? '■' : '🎤'}</Text>
          )}
        </TouchableOpacity>
      </View>
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    gap: spacing.md,
  },
  buttonArea: {
    width: 132,
    height: 132,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  button: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 2,
    borderColor: colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  icon: {
    fontSize: 32,
    color: colors.white,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: '600',
    textAlign: 'center',
  },
});
