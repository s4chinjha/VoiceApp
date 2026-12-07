import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  PanResponder,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type ViewStyle,
} from 'react-native';
import {colors, fontSize, spacing} from '../theme/theme';
import {clamp, roundToStep} from '../utils/numbers';

type Props = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  formatValue?: (value: number) => string;
  disabled?: boolean;
  hint?: string;
  style?: ViewStyle;
};

/**
 * Dependency-free slider.
 *
 * A native slider would add another Android dependency, so this uses
 * PanResponder and the touch position inside the track. The gesture handlers
 * read configuration from refs: recreating the responder during a drag would
 * interrupt the gesture, which is a classic React Native mistake.
 */
export function SettingsSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  formatValue,
  disabled = false,
  hint,
  style,
}: Props) {
  const [trackWidth, setTrackWidth] = useState(0);
  const widthRef = useRef(0);
  const onChangeRef = useRef(onChange);
  const configRef = useRef({min, max, step});

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    configRef.current = {min, max, step};
  }, [min, max, step]);

  const updateFromLocation = useCallback((locationX: number) => {
    const width = widthRef.current;
    if (width <= 0) {
      return;
    }
    const {min: low, max: high, step: size} = configRef.current;
    const position = clamp(locationX / width, 0, 1);
    const raw = low + position * (high - low);
    const snapped = clamp(roundToStep(raw, size), low, high);
    onChangeRef.current(Number(snapped.toFixed(4)));
  }, []);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: event => {
          updateFromLocation(event.nativeEvent.locationX);
        },
        onPanResponderMove: event => {
          updateFromLocation(event.nativeEvent.locationX);
        },
      }),
    [updateFromLocation],
  );

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    widthRef.current = width;
    setTrackWidth(width);
  };

  const ratio = max === min ? 0 : clamp((value - min) / (max - min), 0, 1);
  const thumbSize = 22;
  const thumbLeft = Math.max(0, Math.min(trackWidth - thumbSize, trackWidth * ratio - thumbSize / 2));

  return (
    <View style={[styles.wrapper, style]}>
      <View style={styles.header}>
        <Text style={[styles.label, disabled && styles.dim]}>{label}</Text>
        <Text style={styles.value}>
          {formatValue ? formatValue(value) : value.toFixed(2)}
        </Text>
      </View>

      <View
        style={styles.trackArea}
        onLayout={handleLayout}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min,
          max,
          now: value,
          text: formatValue ? formatValue(value) : undefined,
        }}
        accessibilityActions={[{name: 'increment'}, {name: 'decrement'}]}
        onAccessibilityAction={event => {
          const direction = event.nativeEvent.actionName === 'increment' ? 1 : -1;
          onChange(clamp(Number((value + direction * step).toFixed(4)), min, max));
        }}
        {...(disabled ? {} : responder.panHandlers)}>
        <View style={styles.track} />
        <View style={[styles.fill, {width: `${ratio * 100}%`}, disabled && styles.dim]} />
        <View
          style={[
            styles.thumb,
            {
              width: thumbSize,
              height: thumbSize,
              borderRadius: thumbSize / 2,
              left: thumbLeft,
            },
            disabled && styles.dim,
          ]}
        />
      </View>

      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  value: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  trackArea: {
    height: 40,
    justifyContent: 'center',
  },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.border,
  },
  fill: {
    position: 'absolute',
    left: 0,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  thumb: {
    position: 'absolute',
    backgroundColor: colors.white,
    borderWidth: 3,
    borderColor: colors.primary,
  },
  hint: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 16,
  },
  dim: {
    opacity: 0.45,
  },
});
