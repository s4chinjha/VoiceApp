import React from 'react';
import {DarkTheme, NavigationContainer, type Theme} from '@react-navigation/native';
import {colors} from '../theme/theme';
import {BottomTabNavigator} from './BottomTabNavigator';

const navigationTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.surface,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
    notification: colors.accent,
  },
};

export function AppNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <BottomTabNavigator />
    </NavigationContainer>
  );
}
