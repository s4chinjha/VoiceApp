/**
 * Typed JavaScript facade over the NativeTextToSpeech TurboModule.
 *
 * Events arrive through DeviceEventEmitter: Kotlin emits them with
 * ReactContext.emitDeviceEvent(), which works on the legacy bridge and in
 * bridgeless mode.
 */
import {DeviceEventEmitter, type EmitterSubscription} from 'react-native';
import type {
  TtsEngine,
  TtsInitResult,
  TtsLanguage,
  TtsLanguageResult,
  TtsSettings,
  TtsVoice,
  TtsVoiceResult,
} from './NativeTextToSpeech';
import NativeTextToSpeech from './NativeTextToSpeech';

export type {
  TtsEngine,
  TtsInitResult,
  TtsLanguage,
  TtsLanguageResult,
  TtsSettings,
  TtsVoice,
  TtsVoiceResult,
};

export const TtsEvents = {
  initialized: 'TextToSpeech:onTtsInitialized',
  started: 'TextToSpeech:onSpeechStarted',
  progress: 'TextToSpeech:onSpeechProgress',
  completed: 'TextToSpeech:onSpeechCompleted',
  stopped: 'TextToSpeech:onSpeechStopped',
  error: 'TextToSpeech:onTtsError',
  previewFinished: 'TextToSpeech:onPreviewFinished',
} as const;

export type TtsInitPayload = {
  success: boolean;
  engineName: string;
  error: string;
};
export type TtsUtterancePayload = {utteranceId: string};
export type TtsProgressPayload = {
  utteranceId: string;
  start: number;
  end: number;
};
export type TtsErrorPayload = {
  utteranceId: string;
  code: string;
  message: string;
};
export type TtsPreviewFinishedPayload = {voiceName: string};

export function onTtsEvent<T>(
  event: string,
  handler: (payload: T) => void,
): EmitterSubscription {
  return DeviceEventEmitter.addListener(event, handler);
}

export const TextToSpeech = {
  initialize(engineName = ''): Promise<TtsInitResult> {
    return NativeTextToSpeech.initialize(engineName);
  },

  getEngines(): Promise<TtsEngine[]> {
    return NativeTextToSpeech.getEngines();
  },

  getLanguages(): Promise<TtsLanguage[]> {
    return NativeTextToSpeech.getLanguages();
  },

  getVoices(languageTag = ''): Promise<TtsVoice[]> {
    return NativeTextToSpeech.getVoices(languageTag);
  },

  setLanguage(languageTag: string): Promise<TtsLanguageResult> {
    return NativeTextToSpeech.setLanguage(languageTag);
  },

  setVoice(voiceName: string): Promise<TtsVoiceResult> {
    return NativeTextToSpeech.setVoice(voiceName);
  },

  setSpeechRate(rate: number): void {
    NativeTextToSpeech.setSpeechRate(rate);
  },

  setPitch(pitch: number): void {
    NativeTextToSpeech.setPitch(pitch);
  },

  speak(text: string, append = false): Promise<void> {
    return NativeTextToSpeech.speak(text, append);
  },

  previewVoice(voiceName: string, sampleText: string): Promise<void> {
    return NativeTextToSpeech.previewVoice(voiceName, sampleText);
  },

  stop(): void {
    NativeTextToSpeech.stop();
  },

  restoreDefaults(): Promise<TtsSettings> {
    return NativeTextToSpeech.restoreDefaults();
  },

  shutdown(): void {
    NativeTextToSpeech.shutdown();
  },
};
