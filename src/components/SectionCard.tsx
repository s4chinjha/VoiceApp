import React from 'react';
import {StyleSheet, Text, View, type ViewStyle} from 'react-native';
import {colors, fontSize, spacing} from '../theme/theme';

type Props = {
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  right?: React.ReactNode;
  style?: ViewStyle;
};

/**
 * A titled group. No card, no border, no background: the heading and the gap
 * are enough to separate one block of controls from the next.
 */
export function SectionCard({title, subtitle, children, right, style}: Props) {
  return (
    <View style={[styles.section, style]}>
      {title ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            <Text style={styles.title}>{title}</Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {right}
        </View>
      ) : null}
      <View style={styles.body}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 18,
  },
  body: {
    gap: spacing.md,
  },
});
