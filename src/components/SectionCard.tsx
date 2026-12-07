import React from 'react';
import {StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Props = {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  style?: ViewStyle;
  tone?: 'default' | 'sunken';
};

export function SectionCard({
  title,
  subtitle,
  children,
  right,
  style,
  tone = 'default',
}: Props) {
  return (
    <View style={[styles.card, tone === 'sunken' && styles.sunken, style]}>
      {title ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sunken: {
    backgroundColor: colors.surfaceSunken,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 18,
  },
});
