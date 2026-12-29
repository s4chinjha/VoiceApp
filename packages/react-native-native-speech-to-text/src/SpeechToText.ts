/**
 * Typed JavaScript facade over the NativeSpeechToText TurboModule.
 *
 * Screens and hooks import this file only; they never touch the codegen spec
 * or Android error codes directly.
 *
 * Events: Kotlin emits them with ReactContext.emitDeviceEvent(), which is the
 * public RN API that works both on the legacy bridge and in bridgeless mode.
 * The alternative (declaring EventEmitter fields in the spec) needs a deep
 * type import that React Native 0.88 no longer exposes to TypeScript, so this
 * channel keeps the contract clean and version-safe.
 */
import {DeviceEventEmitter, type EmitterSubscription} from 'react-native';
import type {
  SpeechCapabilities,
  SpeechLocale,
  StartListeningOptions,
} from './NativeSpeechToText';
import NativeSpeechToText from './NativeSpeechToText';

export type {SpeechCapabilities, SpeechLocale, StartListeningOptions};

export const SpeechEvents = {
  ready: 'SpeechToText:onSpeechStart',
  speechDetected: 'SpeechToText:onSpeechDetected',
  endOfSpeech: 'SpeechToText:onSpeechEnd',
  partialResult: 'SpeechToText:onPartialResult',
  finalResult: 'SpeechToText:onFinalResult',
  cancelled: 'SpeechToText:onSpeechCancelled',
  error: 'SpeechToText:onSpeechError',
  volume: 'SpeechToText:onVolumeChanged',
} as const;

export type SpeechPartialResultPayload = {text: string};
export type SpeechFinalResultPayload = {
  text: string;
  confidence: number;
  languageTag: string;
};
export type SpeechErrorPayload = {code: string; message: string};
export type SpeechVolumePayload = {rms: number};

export function onSpeechEvent<T>(
  event: string,
  handler: (payload: T) => void,
): EmitterSubscription {
  return DeviceEventEmitter.addListener(event, handler);
}

export const SpeechToText = {
  getCapabilities(): Promise<SpeechCapabilities> {
    return NativeSpeechToText.getCapabilities();
  },

  getSupportedLocales(): Promise<SpeechLocale[]> {
    return NativeSpeechToText.getSupportedLocales();
  },

  getDeviceLocales(): Promise<SpeechLocale[]> {
    return NativeSpeechToText.getDeviceLocales();
  },

  downloadLanguageModel(languageTag: string): Promise<boolean> {
    return NativeSpeechToText.downloadLanguageModel(languageTag);
  },

  startListening(options: StartListeningOptions): Promise<void> {
    return NativeSpeechToText.startListening(options);
  },

  stopListening(): void {
    NativeSpeechToText.stopListening();
  },

  cancelListening(): void {
    NativeSpeechToText.cancelListening();
  },

  cancelBargeIn(): void {
    NativeSpeechToText.cancelBargeIn();
  },

  cancelWake(): void {
    NativeSpeechToText.cancelWake();
  },
};
