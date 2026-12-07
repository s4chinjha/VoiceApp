import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {Screen} from '../components/Screen';
import {StatusPill, type Tone} from '../components/StatusPill';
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

  return (
    <Screen>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Speech to Text</Text>
        <StatusPill
          label={SPEECH_STATUS_LABEL[speech.status]}
          tone={STATUS_TONE[speech.status]}
        />
      </View>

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
  transcriptBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 320,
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
  },
  copied: {
    color: colors.accent,
    fontSize: fontSize.xs,
  },
});
