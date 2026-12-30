import React, {useEffect, useRef, useState} from 'react';
import {StyleSheet, Switch, Text, View} from 'react-native';
import {useIsFocused} from '@react-navigation/native';
import {Screen} from '../components/Screen';
import {StatusPill, type Tone} from '../components/StatusPill';
import {MicrophoneButton} from '../components/MicrophoneButton';
import {ErrorBanner} from '../components/ErrorBanner';
import {ProgressBar} from '../components/ProgressBar';
import {Button} from '../components/Button';
import {VoiceSelector} from '../components/VoiceSelector';
import {useVoiceAssistant} from '../hooks/useVoiceAssistant';
import {
  ASSISTANT_PHASE_LABEL,
  type AssistantPhase,
} from '../types/assistant';
import {copyToClipboard} from '../utils/clipboard';
import {clamp} from '../utils/numbers';
import {voicePreviewSample} from '../utils/ttsVoices';
import {colors, fontSize, radius, spacing} from '../theme/theme';

const PHASE_TONE: Record<AssistantPhase, Tone> = {
  idle: 'neutral',
  waiting: 'neutral',
  listening: 'active',
  thinking: 'warning',
  speaking: 'success',
  error: 'error',
};

export function SpeechToTextScreen() {
  const isFocused = useIsFocused();
  const assistant = useVoiceAssistant({focused: isFocused});
  const {speech, tts, phase, reply, error, thinking} = assistant;
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimer.current) {
        clearTimeout(copyTimer.current);
      }
    };
  }, []);

  const copyText = [speech.transcript, reply].filter(Boolean).join('\n\n');

  const handleCopy = () => {
    copyToClipboard(copyText);
    setCopied(true);
    if (copyTimer.current) {
      clearTimeout(copyTimer.current);
    }
    copyTimer.current = setTimeout(() => setCopied(false), 2000);
  };

  const volumeLevel = clamp((speech.volume + 2) / 12, 0, 1);
  const canStop =
    thinking ||
    assistant.handsFree ||
    speech.isActive ||
    speech.status === 'processing' ||
    tts.speaking;
  const canClear = Boolean(speech.transcript || speech.partialText || reply || error);

  const wakeDetail = !assistant.wakeEnabled
    ? 'Off — tap Mic to ask.'
    : assistant.wakeListening
      ? 'Listening for “Siri”.'
      : 'Say “Siri” to start a question.';

  const micLabel = tts.speaking
    ? 'Interrupt'
    : thinking
      ? 'Thinking'
      : speech.starting
        ? 'Starting'
        : speech.isActive
          ? 'Listening'
          : 'Mic';

  return (
    <Screen>
      <View style={styles.titleRow}>
        <Text style={styles.title}>Voice Assistant</Text>
        <StatusPill
          label={ASSISTANT_PHASE_LABEL[phase]}
          tone={PHASE_TONE[phase]}
        />
      </View>

      <View style={styles.wakeRow}>
        <View style={styles.wakeText}>
          <Text style={styles.wakeTitle}>Wake word: Siri</Text>
          <Text style={styles.wakeSubtitle}>{wakeDetail}</Text>
        </View>
        <Switch
          accessibilityLabel="Wake word Siri"
          value={assistant.wakeEnabled}
          onValueChange={assistant.setWakeEnabled}
          trackColor={{false: colors.borderStrong, true: colors.primary}}
          thumbColor={colors.white}
        />
      </View>

      <VoiceSelector
        voices={tts.voices}
        value={tts.voiceName}
        onChange={name => {
          void tts.selectVoice(name);
        }}
        onPreview={name => {
          void tts.preview(name, voicePreviewSample(tts.languageTag));
        }}
        previewingVoice={tts.previewingVoice}
        loading={tts.voicesLoading}
        onRefresh={() => {
          void tts.refreshVoices();
        }}
        disabled={tts.initialising || (tts.speaking && !tts.previewingVoice)}
        note="The reply uses this voice for the current language. Android does not report voice gender, so it is not shown."
      />

      <View style={styles.transcriptBox}>
        {speech.transcript || speech.partialText ? (
          <Text style={styles.transcript} selectable>
            {speech.transcript}
            {speech.transcript && speech.partialText ? ' ' : ''}
            {speech.partialText ? (
              <Text style={styles.partial}>{speech.partialText}</Text>
            ) : null}
          </Text>
        ) : reply ? null : (
          <Text style={styles.placeholder}>
            Tap the mic and start talking. It sends after a short pause.
          </Text>
        )}

        {reply ? (
          <View style={styles.replyBlock}>
            <Text style={styles.replyLabel}>Assistant</Text>
            <Text style={styles.transcript} selectable>
              {reply}
            </Text>
          </View>
        ) : null}
      </View>

      {speech.isActive ? (
        <ProgressBar value={volumeLevel} />
      ) : tts.speaking ? (
        <ProgressBar value={tts.progress} />
      ) : null}

      {error ? <ErrorBanner message={error} /> : null}

      <View style={styles.controls}>
        <MicrophoneButton
          active={speech.isActive && !tts.speaking}
          busy={thinking || speech.starting}
          disabled={!speech.capabilities?.serviceAvailable}
          onPress={assistant.toggleMic}
          label={micLabel}
        />
        <Button label="Stop" onPress={assistant.stop} disabled={!canStop} />
      </View>

      <View style={styles.actionRow}>
        <Button
          label="Copy"
          variant="ghost"
          onPress={handleCopy}
          disabled={!copyText}
        />
        <Button
          label="Clear"
          variant="ghost"
          onPress={assistant.clearConversation}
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
  wakeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  wakeText: {
    flex: 1,
    gap: 2,
  },
  wakeTitle: {
    color: colors.text,
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  wakeSubtitle: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    lineHeight: 18,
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
  replyBlock: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    gap: spacing.xs,
  },
  replyLabel: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontWeight: '600',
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
