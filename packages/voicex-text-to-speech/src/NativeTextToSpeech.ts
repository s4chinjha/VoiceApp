/**
 * TurboModule spec for Android TextToSpeech.
 *
 * Generated Kotlin base class:
 *   com/nativespeech/tts/specs/NativeTextToSpeechSpec.java
 *
 * Everything here mirrors what android.speech.tts.TextToSpeech can actually
 * report. Where Android has no API (for example voice gender) the field simply
 * does not exist, instead of being filled with a guess.
 */
import {TurboModuleRegistry, type TurboModule} from 'react-native';

export type TtsInitResult = {
  success: boolean;
  engineName: string;
  defaultLanguageTag: string;
  defaultVoiceName: string;
  rate: number;
  pitch: number;
};

export type TtsEngine = {
  name: string;
  label: string;
};

export type TtsLanguage = {
  tag: string;
  displayName: string;
  voiceCount: number;
  /** True when the engine supports the locale but needs voice data. */
  missingData: boolean;
};

export type TtsVoice = {
  name: string;
  languageTag: string;
  displayName: string;
  /** very_low | low | normal | high | very_high */
  quality: string;
  /** very_low | low | normal | high | very_high */
  latency: string;
  networkRequired: boolean;
  /** True when the voice is listed but its data is not downloaded. */
  notInstalled: boolean;
  isDefault: boolean;
};

export type TtsLanguageResult = {
  success: boolean;
  /** available | missing_data | not_supported | not_initialized */
  code: string;
  languageTag: string;
  voiceName: string;
};

export type TtsVoiceResult = {
  success: boolean;
  voiceName: string;
  languageTag: string;
};

export type TtsSettings = {
  languageTag: string;
  voiceName: string;
  rate: number;
  pitch: number;
};

export interface Spec extends TurboModule {
  /** Empty string means the system default engine. */
  initialize(engineName: string): Promise<TtsInitResult>;
  getEngines(): Promise<Array<TtsEngine>>;
  getLanguages(): Promise<Array<TtsLanguage>>;
  /** Empty string returns voices for every locale. */
  getVoices(languageTag: string): Promise<Array<TtsVoice>>;
  setLanguage(languageTag: string): Promise<TtsLanguageResult>;
  setVoice(voiceName: string): Promise<TtsVoiceResult>;
  setSpeechRate(rate: number): void;
  setPitch(pitch: number): void;
  /**
   * Android truncates a single utterance at TextToSpeech.getMaxSpeechInputLength()
   * (~4000 chars), so long text is sent in chunks. `append` maps to QUEUE_ADD
   * instead of QUEUE_FLUSH.
   */
  speak(text: string, append: boolean): Promise<void>;
  /** Plays a short sample with a voice, then restores the previous voice. */
  previewVoice(voiceName: string, sampleText: string): Promise<void>;
  stop(): void;
  restoreDefaults(): Promise<TtsSettings>;
  shutdown(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('NativeTextToSpeech');
