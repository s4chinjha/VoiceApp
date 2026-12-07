import React from 'react';
import {StyleSheet, View} from 'react-native';
import {colors} from '../theme/theme';

type Props = {
  value: number; // 0..1
  height?: number;
};

export function ProgressBar({value, height = 3}: Props) {
  const clamped = Math.min(1, Math.max(0, value));
  return (
    <View style={[styles.track, {height}]}>
      <View style={[styles.fill, {width: `${clamped * 100}%`}]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 999,
  },
});
