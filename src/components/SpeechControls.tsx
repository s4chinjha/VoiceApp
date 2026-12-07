import React from 'react';
import {StyleSheet, View} from 'react-native';
import {spacing} from '../theme/theme';
import {Button} from './Button';

type Props = {
  onStop: () => void;
  onClear: () => void;
  onCopy: () => void;
  canStop: boolean;
  canClear: boolean;
  canCopy: boolean;
};

export function SpeechControls({onStop, onClear, onCopy, canStop, canClear, canCopy}: Props) {
  return (
    <View style={styles.row}>
      <Button label="Stop" variant="ghost" onPress={onStop} disabled={!canStop} style={styles.item} />
      <Button label="Copy" variant="ghost" onPress={onCopy} disabled={!canCopy} style={styles.item} />
      <Button label="Clear" variant="ghost" onPress={onClear} disabled={!canClear} style={styles.item} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  item: {
    flex: 1,
  },
});
