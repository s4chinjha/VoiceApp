import React, {useMemo, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {Screen} from '../components/Screen';
import {SectionCard} from '../components/SectionCard';
import {StatusPill} from '../components/StatusPill';
import {SelectField} from '../components/SelectField';
import {LanguageSelector} from '../components/LanguageSelector';
import {VoiceSelector} from '../components/VoiceSelector';
import {SettingsSlider} from '../components/SettingsSlider';
import {TextInputArea} from '../components/TextInputArea';
import {Button} from '../components/Button';
import {ErrorBanner} from '../components/ErrorBanner';
import {ProgressBar} from '../components/ProgressBar';
import {useTextToSpeech} from '../hooks/useTextToSpeech';
import {DEFAULT_SAMPLE_TEXT} from '../types/tts';
import {readClipboard} from '../utils/clipboard';
import {colors, fontSize, radius, spacing} from '../theme/theme';

const MAX_TEXT_LENGTH = 5000;

export function TextToSpeechScreen() {
  const tts = useTextToSpeech();
  const [text, setText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const languageOptions = useMemo(
    () =>
      tts.languages.map(language => ({
        tag: language.tag,
        displayName: language.displayName || language.tag,
        badges: [
          language.voiceCount > 0 ? `${language.voiceCount} voices` : 'No voices',
          language.missingData ? 'Data missing' : '',
        ].filter(Boolean),
      })),
    [tts.languages],
  );

  const engineOptions = useMemo(
    () => [
      {value: '', label: 'System default engine', sublabel: tts.init?.engineName ?? ''},
      ...tts.engines.map(engine => ({
        value: engine.name,
        label: engine.label || engine.name,
        sublabel: engine.name,
      })),
    ],
    [tts.engines, tts.init?.engineName],
  );

  const handlePaste = async () => {
    const clip = await readClipboard();
    if (!clip) {
      setNotice('The clipboard is empty.');
      return;
    }
    setText(previous => (previous ? `${previous} ${clip}` : clip).slice(0, MAX_TEXT_LENGTH));
    setNotice(null);
  };

  const previewSample =
    text.trim().length > 0 && text.trim().length <= 200 ? text.trim() : DEFAULT_SAMPLE_TEXT;

  const canSpeak = Boolean(tts.init?.success) && !tts.initialising && text.trim().length > 0;

  return (
    <Screen>
      <View style={styles.header}>
        <Text style={styles.title}>Text to Speech</Text>
        <Text style={styles.subtitle}>
          Voices, locales and dialects are read from the text-to-speech engine
          installed on this device.
        </Text>
      </View>

      {tts.error ? <ErrorBanner message={tts.error} /> : null}

      <SectionCard title="Engine" subtitle="Android can host more than one TTS engine.">
        <SelectField
          label="Text-to-speech engine"
          value={tts.engineName}
          options={engineOptions}
          onChange={tts.changeEngine}
          disabled={tts.initialising || tts.speaking}
          loading={tts.initialising}
          placeholder="System default engine"
          sheetTitle="Choose engine"
          emptyMessage="No text-to-speech engine is installed."
          note="Switching engines re-initialises Android's TextToSpeech service. Each engine has its own languages and voices."
        />
        <Text style={styles.meta}>
          {tts.init?.success
            ? `Active engine: ${tts.init.engineName || 'system default'}`
            : 'Waiting for the engine to initialise…'}
        </Text>
      </SectionCard>

      <SectionCard title="Text">
        <TextInputArea
          value={text}
          onChangeText={value => {
            setText(value);
            setNotice(null);
          }}
          placeholder="Type or paste something to speak…"
          minHeight={180}
          maxLength={MAX_TEXT_LENGTH}
          actions={[
            {label: 'Paste', onPress: handlePaste},
            {label: 'Clear', onPress: () => setText(''), disabled: text.length === 0},
          ]}
          footer={
            text.length > 3500 ? (
              <Text style={styles.meta}>
                Long text is spoken in parts because Android limits one utterance
                to about 4000 characters.
              </Text>
            ) : null
          }
        />
        {notice ? <Text style={styles.notice}>{notice}</Text> : null}
      </SectionCard>

      <SectionCard
        title="Voice"
        subtitle="Locale, dialect and voice all come from the engine. A different locale does not always mean a different accent."
        right={<StatusPill label={`${tts.voices.length} voices`} tone="neutral" />}>
        <LanguageSelector
          value={tts.languageTag}
          options={languageOptions}
          onChange={tag => {
            void tts.selectLanguage(tag);
          }}
          loading={tts.initialising}
          disabled={tts.speaking}
          note="Supported but not installed languages need their voice data downloaded in Android's text-to-speech settings."
          emptyMessage="The engine reported no languages."
        />

        <VoiceSelector
          voices={tts.voices}
          value={tts.voiceName}
          onChange={name => {
            void tts.selectVoice(name);
          }}
          onPreview={name => {
            void tts.preview(name, previewSample);
          }}
          previewingVoice={tts.previewingVoice}
          loading={tts.voicesLoading}
          onRefresh={() => {
            void tts.refreshVoices();
          }}
          disabled={tts.speaking && !tts.previewingVoice}
        />
      </SectionCard>

      <SectionCard
        title="Speech settings"
        subtitle="Applied to the engine immediately."
        right={
          <Button
            label="Reset"
            variant="ghost"
            onPress={() => {
              void tts.restoreDefaults();
            }}
            disabled={tts.initialising}
          />
        }>
        <SettingsSlider
          label="Speech rate"
          value={tts.rate}
          min={0.5}
          max={2}
          step={0.05}
          onChange={tts.changeRate}
          formatValue={value => `${value.toFixed(2)}×`}
          disabled={tts.initialising}
          hint="0.5× is slow, 2.00× is fast. Android's normal rate is 1.00×."
        />
        <SettingsSlider
          label="Pitch"
          value={tts.pitch}
          min={0.5}
          max={2}
          step={0.05}
          onChange={tts.changePitch}
          formatValue={value => value.toFixed(2)}
          disabled={tts.initialising}
          hint="Lower values sound deeper, higher values sound brighter."
        />
      </SectionCard>

      <SectionCard
        title="Playback"
        right={<StatusPill label={tts.speaking ? 'Speaking' : 'Idle'} tone={tts.speaking ? 'active' : 'neutral'} pulse={tts.speaking} />}>
        <ProgressBar value={tts.progress} />
        <View style={styles.actions}>
          <Button
            label="Speak"
            variant="primary"
            onPress={() => {
              void tts.speak(text);
            }}
            disabled={!canSpeak || tts.speaking}
            style={styles.action}
          />
          <Button
            label="Stop"
            variant="danger"
            onPress={tts.stop}
            disabled={!tts.speaking}
            style={styles.action}
          />
        </View>
        <Text style={styles.meta}>
          Android's TextToSpeech API has no pause/resume. Stop ends the utterance;
          to resume, speak the text again. Word-level progress only appears when
          the engine reports range events.
        </Text>
      </SectionCard>

      <Text style={styles.footnote}>
        Android does not expose voice gender or a guaranteed accent, so this screen
        only shows what the engine actually reports: name, locale, quality, latency
        and whether a network is required.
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
  meta: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
  notice: {
    color: colors.warning,
    fontSize: fontSize.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  action: {
    flex: 1,
  },
  footnote: {
    color: colors.textDim,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
});
