import React, {useEffect, useMemo, useRef, useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';
import {Screen} from '../components/Screen';
import {SectionCard} from '../components/SectionCard';
import {StatusPill, type Tone} from '../components/StatusPill';
import {Chip} from '../components/Chip';
import {LanguageSelector} from '../components/LanguageSelector';
import {ToggleRow} from '../components/ToggleRow';
import {MicrophoneButton} from '../components/MicrophoneButton';
import {SpeechControls} from '../components/SpeechControls';
import {ErrorBanner} from '../components/ErrorBanner';
import {ProgressBar} from '../components/ProgressBar';
import {Button} from '../components/Button';
import {useSpeechToText} from '../hooks/useSpeechToText';
import {SPEECH_STATUS_LABEL, type SpeechStatus} from '../types/speech';
import {copyToClipboard} from '../utils/clipboard';
import {clamp} from '../utils/numbers';
import {colors, fontSize, radius, spacing} from '../theme/theme';

const STATUS_TONE: Record<SpeechStatus, Tone> = {
  idle: 'neutral',
  listening: 'active',
  speechDetected: 'active',
  processing: 'warning',
  completed: 'success',
  error: 'error',
};

export function SpeechToTextScreen() {
  const speech = useSpeechToText();
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        clearTimeout(copyTimer.current);
      }
    };
  }, []);

  const languageOptions = useMemo(
    () =>
      speech.languages.map(locale => ({
        tag: locale.tag,
        displayName: locale.displayName || locale.tag,
        badges: [
          locale.installed ? 'On-device' : '',
          locale.downloadable ? 'Downloadable' : '',
          locale.online ? 'Online' : '',
        ].filter(Boolean),
      })),
    [speech.languages],
  );

  const handleCopy = () => {
    copyToClipboard(speech.transcript);
    setCopied(true);
    if (copyTimer.current) {
      clearTimeout(copyTimer.current);
    }
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  const volumeLevel = clamp((speech.volume + 2) / 12, 0, 1);
  const statusLabel = SPEECH_STATUS_LABEL[speech.status];

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>Speech to Text</Text>
        <Text style={styles.subtitle}>
          Android's SpeechRecognizer does the work. Language support depends on the
          recognition service installed on this device.
        </Text>
      </View>

      {speech.error ? <ErrorBanner message={speech.error} /> : null}

      <SectionCard
        title="Language"
        subtitle={
          speech.capabilities?.languagesQueryable
            ? 'Read from the recognition service on this device.'
            : 'This Android version cannot list recogniser languages, so you can enter a language tag manually.'
        }>
        {speech.capabilities?.languagesQueryable ? (
          <LanguageSelector
            value={speech.languageTag}
            options={languageOptions}
            onChange={speech.setLanguageTag}
            loading={speech.localesLoading}
            onRefresh={speech.refresh}
            disabled={speech.isActive}
            note="On-device means the language model is already installed. Downloadable means Android can install it. Online needs a network connection."
            emptyMessage="The recognition service did not report any languages. You can still enter a tag manually below."
          />
        ) : null}

        {!speech.capabilities?.languagesQueryable ? (
          <View style={styles.manualBlock}>
            <Text style={styles.manualLabel}>Language tag (BCP-47)</Text>
            <TextInput
              value={speech.manualLanguageTag}
              onChangeText={speech.setManualLanguageTag}
              placeholder={speech.deviceLocales[0]?.tag ?? 'en-US'}
              placeholderTextColor={colors.textDim}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!speech.isActive}
              style={styles.manualInput}
            />
            <Text style={styles.manualHint}>
              Examples: en-US, hi-IN, fr-FR. Android 12 and older do not expose the
              recogniser language list, so the app sends this tag as a hint and
              shows whatever script the engine returns.
            </Text>
          </View>
        ) : null}

        <View style={styles.chipRow}>
          <Chip
            label={
              speech.capabilities?.serviceAvailable
                ? 'Service available'
                : 'No service found'
            }
            positive={Boolean(speech.capabilities?.serviceAvailable)}
          />
          <Chip
            label={
              speech.capabilities?.onDeviceAvailable
                ? 'On-device available'
                : 'On-device unavailable'
            }
            positive={Boolean(speech.capabilities?.onDeviceAvailable)}
            muted={!speech.capabilities?.onDeviceAvailable}
          />
          <Chip label={`API ${speech.capabilities?.apiLevel ?? '—'}`} muted />
          {speech.capabilities?.services?.length ? (
            <Chip label={speech.capabilities.services[0]} muted />
          ) : null}
        </View>
      </SectionCard>

      <SectionCard
        title="Session"
        right={
          <StatusPill
            label={statusLabel}
            tone={STATUS_TONE[speech.status]}
            pulse={speech.isActive}
          />
        }>
        <ProgressBar value={speech.isActive ? volumeLevel : 0} />
        <Text style={styles.sessionHint}>
          {speech.status === 'idle'
            ? 'Tap the microphone to start listening.'
            : speech.status === 'listening'
            ? 'Waiting for speech…'
            : speech.status === 'speechDetected'
            ? 'Speech detected, keep talking.'
            : speech.status === 'processing'
            ? 'Waiting for the recogniser to return text.'
            : speech.status === 'completed'
            ? 'Utterance finished. Tap the microphone to speak again.'
            : 'Fix the problem above, then try again.'}
        </Text>
      </SectionCard>

      <SectionCard
        title="Transcript"
        subtitle={
          speech.transcript
            ? `${speech.transcript.length} characters`
            : 'Recognised text appears here in the script returned by the engine.'
        }>
        {speech.transcript ? (
          <Text selectable style={styles.transcript}>
            {speech.transcript}
          </Text>
        ) : (
          <Text style={styles.empty}>Nothing recognised yet.</Text>
        )}

        {speech.partialText ? (
          <View style={styles.partialBox}>
            <Text style={styles.partialLabel}>Partial</Text>
            <Text style={styles.partialText}>{speech.partialText}</Text>
          </View>
        ) : null}

        <SpeechControls
          onStop={speech.stop}
          onClear={speech.clear}
          onCopy={handleCopy}
          canStop={speech.isActive || speech.status === 'processing'}
          canClear={Boolean(speech.transcript || speech.partialText || speech.error)}
          canCopy={Boolean(speech.transcript)}
        />
        {copied ? <Text style={styles.copied}>Copied to clipboard</Text> : null}
      </SectionCard>

      <View style={styles.micBlock}>
        <MicrophoneButton
          active={speech.isActive}
          busy={speech.starting}
          disabled={!speech.capabilities?.serviceAvailable}
          onPress={speech.toggle}
          label={
            speech.starting
              ? 'Starting…'
              : speech.isActive
              ? 'Tap to stop'
              : 'Tap to speak'
          }
        />
      </View>

      <SectionCard title="Options" subtitle="Everything below is a real Android switch, not a mock.">
        <ToggleRow
          label="Partial results"
          description="Show words while you are still speaking."
          value={speech.partialResultsEnabled}
          onValueChange={speech.setPartialResultsEnabled}
          disabled={speech.isActive}
        />
        <ToggleRow
          label="On-device recognition"
          description={
            speech.capabilities?.onDeviceAvailable
              ? 'Use the recogniser that runs without a network connection.'
              : 'This device has no on-device recogniser, so the switch cannot be enabled.'
          }
          value={speech.onDeviceEnabled}
          onValueChange={speech.setOnDeviceEnabled}
          disabled={!speech.capabilities?.onDeviceAvailable || speech.isActive}
        />
        <ToggleRow
          label="Continuous session"
          description="Android has no continuous mode, so the app restarts the recogniser after every utterance. It stops after repeated failures."
          value={speech.continuous}
          onValueChange={speech.setContinuous}
          disabled={speech.isActive}
        />
        {speech.capabilities?.languagesQueryable && speech.capabilities.onDeviceAvailable ? (
          <Button
            label="Download on-device model"
            variant="ghost"
            onPress={speech.downloadModel}
            disabled={!speech.effectiveLanguage || speech.isActive}
            style={styles.secondaryAction}
          />
        ) : null}
      </SectionCard>

      <Text style={styles.footnote}>
        The recognition service decides how long silence ends an utterance, whether
        a network is used, and which languages it actually recognises. Results are
        displayed exactly as returned, so Hindi text stays in Devanagari.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: spacing.xs,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: '800',
  },
  subtitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 20,
  },
  manualBlock: {
    gap: spacing.sm,
  },
  manualLabel: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  manualInput: {
    backgroundColor: colors.surfaceSunken,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.text,
    fontSize: fontSize.md,
  },
  manualHint: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  sessionHint: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 19,
  },
  transcript: {
    color: colors.text,
    fontSize: fontSize.lg,
    lineHeight: 27,
  },
  empty: {
    color: colors.textDim,
    fontSize: fontSize.md,
    fontStyle: 'italic',
  },
  partialBox: {
    backgroundColor: colors.surfaceSunken,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 2,
    borderWidth: 1,
    borderColor: colors.border,
  },
  partialLabel: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  partialText: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    lineHeight: 22,
  },
  copied: {
    color: colors.accent,
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  micBlock: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  secondaryAction: {
    marginTop: spacing.sm,
  },
  footnote: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
});
