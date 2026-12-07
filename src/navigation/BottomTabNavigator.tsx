import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {StyleSheet} from 'react-native';
import {colors, fontSize} from '../theme/theme';
import {SpeechToTextScreen} from '../screens/SpeechToTextScreen';
import {TextToSpeechScreen} from '../screens/TextToSpeechScreen';

export type RootTabParamList = {
  SpeechToText: undefined;
  TextToSpeech: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

/**
 * Two tabs, no icons. Both screens stay mounted, so switching tabs preserves
 * the transcript, the selected language and the TTS settings.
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
        options={{tabBarLabel: 'Speech to Text'}}
      />
      <Tab.Screen
        name="TextToSpeech"
        component={TextToSpeechScreen}
        options={{tabBarLabel: 'Text to Speech'}}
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
    fontSize: fontSize.sm,
    fontWeight: '500',
  },
});
