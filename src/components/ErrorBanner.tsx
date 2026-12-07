import React from 'react';
import {StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Props = {
  message: string;
  style?: ViewStyle;
};

export function ErrorBanner({message, style}: Props) {
  return (
    <View style={[styles.banner, style]} accessibilityRole="alert">
      <View style={styles.iconBadge}>
        <Text style={styles.icon}>!</Text>
      </View>
      <Text style={styles.message}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 122, 0.4)',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  iconBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.danger,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  icon: {
    color: colors.white,
    fontSize: fontSize.xs,
    fontWeight: '800',
  },
  message: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.sm,
    lineHeight: 19,
  },
});
