import React from 'react';
import {DefaultTheme, NavigationContainer, type Theme} from '@react-navigation/native';
import {colors} from '../theme/theme';
import {BottomTabNavigator} from './BottomTabNavigator';

const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.background,
    card: colors.background,
    text: colors.text,
    border: colors.border,
    primary: colors.primary,
    notification: colors.primary,
  },
};

export function AppNavigator() {
  return (
    <NavigationContainer theme={navigationTheme}>
      <BottomTabNavigator />
    </NavigationContainer>
  );
}
