import React, {useEffect, useMemo, useRef, useState} from 'react';
import {StyleSheet, Text, TextInput, View} from 'react-native';
import {Screen} from '../components/Screen';
import {SectionCard} from '../components/SectionCard';
import {StatusPill, type Tone} from '../components/StatusPill';
import {LanguageSelector} from '../components/LanguageSelector';
import {ToggleRow} from '../components/ToggleRow';
import {MicrophoneButton} from '../components/MicrophoneButton';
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
  const canStop = speech.isActive || speech.status === 'processing';
  const canClear = Boolean(speech.transcript || speech.partialText || speech.error);
  const canDownloadModel = Boolean(
    speech.capabilities?.languagesQueryable &&
      speech.capabilities?.onDeviceAvailable &&
      speech.effectiveLanguage,
  );

  const capabilityLine = speech.capabilities
    ? [
        speech.capabilities.serviceAvailable ? 'Service available' : 'No recognition service',
        speech.capabilities.onDeviceAvailable ? 'On-device available' : 'No on-device model',
        `API ${speech.capabilities.apiLevel}`,
      ].join(' · ')
    : 'Checking the recognition service…';

  return (
    <Screen>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Speech to Text</Text>
        <StatusPill
          label={SPEECH_STATUS_LABEL[speech.status]}
          tone={STATUS_TONE[speech.status]}
        />
      </View>

      {speech.capabilities?.languagesQueryable ? (
        <LanguageSelector
          value={speech.languageTag}
          options={languageOptions}
          onChange={speech.setLanguageTag}
          loading={speech.localesLoading}
          onRefresh={speech.refresh}
          disabled={speech.isActive}
          note="On-device means the language model is installed. Downloadable means Android can install it. Online needs a network connection."
          emptyMessage="The recognition service did not report any languages."
        />
      ) : (
        <View style={styles.manualBlock}>
          <Text style={styles.label}>Language tag</Text>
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
          <Text style={styles.hint}>
            Android 12 and older cannot list recogniser languages. The tag is sent
            as a hint, for example en-US or hi-IN.
          </Text>
        </View>
      )}

      <View style={styles.transcriptBox}>
        {speech.transcript || speech.partialText ? (
          <Text style={styles.transcript} selectable>
            {speech.transcript}
            {speech.transcript && speech.partialText ? ' ' : ''}
            {speech.partialText ? (
              <Text style={styles.partial}>{speech.partialText}</Text>
            ) : null}
          </Text>
        ) : (
          <Text style={styles.placeholder}>Press the mic and start speaking.</Text>
        )}
      </View>

      {speech.isActive ? <ProgressBar value={volumeLevel} /> : null}

      {speech.error ? <ErrorBanner message={speech.error} /> : null}

      <View style={styles.controls}>
        <MicrophoneButton
          active={speech.isActive}
          busy={speech.starting}
          disabled={!speech.capabilities?.serviceAvailable}
          onPress={speech.toggle}
          label={speech.starting ? 'Starting' : speech.isActive ? 'Listening' : 'Mic'}
        />
        <Button label="Stop" onPress={speech.stop} disabled={!canStop} />
      </View>

      <View style={styles.actionRow}>
        <Button
          label="Copy"
          variant="ghost"
          onPress={handleCopy}
          disabled={!speech.transcript}
        />
        <Button
          label="Clear"
          variant="ghost"
          onPress={speech.clear}
          disabled={!canClear}
        />
        {copied ? <Text style={styles.copied}>Copied</Text> : null}
      </View>

      <SectionCard title="Options">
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
              ? 'Run without a network connection.'
              : 'This device has no on-device recogniser.'
          }
          value={speech.onDeviceEnabled}
          onValueChange={speech.setOnDeviceEnabled}
          disabled={!speech.capabilities?.onDeviceAvailable || speech.isActive}
        />
        <ToggleRow
          label="Continuous session"
          description="Android restarts the recogniser after every utterance. It stops after repeated failures."
          value={speech.continuous}
          onValueChange={speech.setContinuous}
          disabled={speech.isActive}
        />
        {canDownloadModel ? (
          <Button
            label="Download on-device model"
            variant="ghost"
            onPress={speech.downloadModel}
            disabled={speech.isActive}
            style={styles.download}
          />
        ) : null}
      </SectionCard>

      <Text style={styles.footnote}>{capabilityLine}</Text>
      <Text style={styles.footnote}>
        Results are shown exactly as the service returns them, so Hindi stays in
        Devanagari. The service decides how silence ends an utterance and whether a
        network is used.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  title: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontWeight: '600',
  },
  manualBlock: {
    gap: spacing.sm,
  },
  label: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  manualInput: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    color: colors.text,
    fontSize: fontSize.md,
  },
  hint: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
  transcriptBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 200,
  },
  transcript: {
    color: colors.text,
    fontSize: fontSize.lg,
    lineHeight: 26,
  },
  partial: {
    color: colors.textDim,
  },
  placeholder: {
    color: colors.textDim,
    fontSize: fontSize.md,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.sm,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: -spacing.sm,
  },
  copied: {
    color: colors.accent,
    fontSize: fontSize.xs,
  },
  download: {
    alignSelf: 'flex-start',
    paddingHorizontal: 0,
  },
  footnote: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
});
