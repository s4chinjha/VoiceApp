import React from 'react';
import {StyleSheet, Text} from 'react-native';
import {colors, fontSize} from '../theme/theme';

type Props = {
  message: string;
  style?: React.ComponentProps<typeof Text>['style'];
};

/** Errors are one red sentence, like a form validation message. */
export function ErrorBanner({message, style}: Props) {
  return (
    <Text style={[styles.message, style]} accessibilityRole="alert">
      {message}
    </Text>
  );
}

const styles = StyleSheet.create({
  message: {
    color: colors.danger,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
});
