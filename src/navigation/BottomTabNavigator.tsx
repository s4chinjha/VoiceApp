import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {StyleSheet, Text, View} from 'react-native';
import {colors, fontSize} from '../theme/theme';
import {HomeScreen} from '../screens/HomeScreen';
import {SpeechToTextScreen} from '../screens/SpeechToTextScreen';
import {TextToSpeechScreen} from '../screens/TextToSpeechScreen';

export type RootTabParamList = {
  Home: undefined;
  SpeechToText: undefined;
  TextToSpeech: undefined;
};

const Tab = createBottomTabNavigator<RootTabParamList>();

const TAB_ICON: Record<keyof RootTabParamList, string> = {
  Home: '⌂',
  SpeechToText: '🎤',
  TextToSpeech: '🔊',
};

const TAB_LABEL: Record<keyof RootTabParamList, string> = {
  Home: 'Home',
  SpeechToText: 'Speech to Text',
  TextToSpeech: 'Text to Speech',
};

/**
 * Bottom tabs keep every screen mounted, so switching tabs preserves the
 * transcript, the selected language and the TTS settings without any global
 * state library.
 */
export function BottomTabNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textDim,
        tabBarStyle: styles.tabBar,
        tabBarLabelStyle: styles.tabLabel,
        tabBarLabel: TAB_LABEL[route.name],
        tabBarIcon: ({focused}) => (
          <View style={[styles.iconWrap, focused && styles.iconWrapActive]}>
            <Text style={styles.icon}>{TAB_ICON[route.name]}</Text>
          </View>
        ),
      })}>
      <Tab.Screen name="Home" component={HomeScreen} />
      <Tab.Screen name="SpeechToText" component={SpeechToTextScreen} />
      <Tab.Screen name="TextToSpeech" component={TextToSpeechScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: colors.surface,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    paddingTop: 6,
  },
  tabLabel: {
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
  iconWrap: {
    width: 28,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapActive: {
    backgroundColor: colors.primarySoft,
  },
  icon: {
    fontSize: 15,
    color: colors.text,
  },
});
