import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {StyleSheet, Text, View} from 'react-native';
import {colors, fontSize} from '../theme/theme';
import {SpeechToTextScreen} from '../screens/SpeechToTextScreen';
import {TextToSpeechScreen} from '../screens/TextToSpeechScreen';

export type RootTabParamList = {
  SpeechToText: undefined;
  TextToSpeech: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

/**
 * Icon components are created once, at module scope, so the tab bar does not
 * see a new component type on every render.
 */
function createTabIcon(glyph: string) {
  return function TabIcon({focused}: {focused: boolean}) {
    return (
      <View style={[styles.iconWrap, !focused && styles.iconIdle]}>
        <Text style={styles.icon}>{glyph}</Text>
      </View>
    );
  };
}

const SpeechTabIcon = createTabIcon('🎤');
const TextToSpeechTabIcon = createTabIcon('🔊');

/**
 * Two tabs. Both screens stay mounted, so switching tabs preserves the
 * transcript, the selected language and the TTS settings.
 */
export function BottomTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textDim,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
      }}>
      <Tab.Screen
        name="SpeechToText"
        component={SpeechToTextScreen}
        options={{tabBarLabel: 'Speech to Text', tabBarIcon: SpeechTabIcon}}
      />
      <Tab.Screen
        name="TextToSpeech"
        component={TextToSpeechScreen}
        options={{tabBarLabel: 'Text to Speech', tabBarIcon: TextToSpeechTabIcon}}
      />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.background,
    borderTopColor: colors.border,
    borderTopWidth: 1,
  },
  tabLabel: {
    fontSize: fontSize.xs,
    fontWeight: '500',
  },
  iconWrap: {
    width: 24,
    height: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconIdle: {
    opacity: 0.5,
  },
  icon: {
    fontSize: 18,
    lineHeight: 22,
    textAlign: 'center',
  },
});
