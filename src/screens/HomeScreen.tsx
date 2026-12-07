import React from 'react';
import type {BottomTabScreenProps} from '@react-navigation/bottom-tabs';
import {StyleSheet, Text, View} from 'react-native';
import type {RootTabParamList} from '../navigation/BottomTabNavigator';
import {Screen} from '../components/Screen';
import {FeatureCard} from '../components/FeatureCard';
import {colors, fontSize, radius, spacing} from '../theme/theme';

type Props = BottomTabScreenProps<RootTabParamList, 'Home'>;

export function HomeScreen({navigation}: Props) {
  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>ANDROID · KOTLIN · REACT NATIVE</Text>
        <Text style={styles.title}>Voice App</Text>
        <Text style={styles.subtitle}>
          Speech and voice, powered by the Android platform APIs that are already on
          your device.
        </Text>
      </View>

      <View style={styles.cards}>
        <FeatureCard
          icon="🎤"
          title="Speech to Text"
          description="Convert your voice into text."
          footer="SpeechRecognizer · languages read from the service"
          onPress={() => navigation.navigate('SpeechToText')}
        />
        <FeatureCard
          icon="🔊"
          title="Text to Speech"
          description="Convert written text into speech."
          footer="TextToSpeech · voices and locales read from the engine"
          onPress={() => navigation.navigate('TextToSpeech')}
        />
      </View>

      <View style={styles.note}>
        <Text style={styles.noteTitle}>How this works</Text>
        <Text style={styles.noteBody}>
          Kotlin modules wrap Android's speech services. React Native renders the
          interface and holds the app state. Nothing is sent to a third-party
          backend by this app; everything depends on the recognition service and
          text-to-speech engine installed on the device.
        </Text>
        <Text style={styles.noteBody}>
          Available languages, voices and offline support differ per device. The
          lists you see inside each screen are read from Android at runtime.
        </Text>
      </View>

      <View style={styles.chipsRow}>
        <View style={styles.chip}>
          <Text style={styles.chipText}>No Expo</Text>
        </View>
        <View style={styles.chip}>
          <Text style={styles.chipText}>No cloud SDK</Text>
        </View>
        <View style={styles.chip}>
          <Text style={styles.chipText}>TurboModules</Text>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  eyebrow: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xxl,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    lineHeight: 22,
    maxWidth: '92%',
  },
  cards: {
    gap: spacing.md,
  },
  note: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  noteTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  noteBody: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: colors.primarySoft,
  },
  chipText: {
    color: colors.primary,
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
});
