/**
 * TurboModule spec for Android speech recognition.
 *
 * This file is the contract between TypeScript and Kotlin. React Native
 * codegen reads it at build time and generates:
 *
 *   android/build/generated/source/codegen/java/com/nativespeech/stt/specs/NativeSpeechToTextSpec.java
 *
 * The Kotlin class com.nativespeech.stt.SpeechToTextModule extends that
 * generated class, so any mismatch between this file and the Kotlin module is
 * a compile-time error rather than a runtime crash.
 *
 * Only plain data crosses the boundary. No Android `Intent`, `Bundle`,
 * `Locale` or error constant is ever visible to JavaScript.
 */
import {TurboModuleRegistry, type TurboModule} from 'react-native';

/**
 * One recognisable language.
 *
 * `installed` / `downloadable` only describe *on-device* models and are only
 * meaningful on API 33+, where Android can report them. `online` describes
 * network recognition. A locale can be `online` only, or both.
 */
export type SpeechLocale = {
  tag: string;
  displayName: string;
  installed: boolean;
  downloadable: boolean;
  online: boolean;
};

export type SpeechCapabilities = {
  serviceAvailable: boolean;
  onDeviceAvailable: boolean;
  /** True when Android can enumerate languages (API 33+). */
  languagesQueryable: boolean;
  permissionGranted: boolean;
  apiLevel: number;
  /** Packages implementing android.speech.RecognitionService. */
  services: Array<string>;
};

export type StartListeningOptions = {
  /** BCP-47 tag, e.g. "hi-IN". Empty string means "let the engine decide". */
  languageTag: string;
  partialResults: boolean;
  preferOffline: boolean;
  useOnDevice: boolean;
  continuous: boolean;
  /**
   * Ask the recogniser to identify the spoken language itself and, where the
   * service supports it, follow a switch between the allowed languages
   * (Android 14+). Ignored on older versions, which always return `languageTag`.
   */
  languageDetection: boolean;
  /**
   * Languages detection may choose from. Empty means no restriction. Only
   * meaningful together with `languageDetection`.
   */
  languageDetectionAllowedLanguages: Array<string>;
  /**
   * Marks this session as the interruption monitor that listens while a reply
   * is read aloud. The host app should leave playback running for this
   * session and stop playback before starting a normal session.
   */
  bargeIn: boolean;
  /**
   * Keep a continuous session waiting indefinitely. Recoverable no-match and
   * timeout errors restart quietly without counting toward the failure cap or
   * emitting end-of-speech, which is meant for the in-app wake-word listener.
   */
  keepAlive: boolean;
};

export interface Spec extends TurboModule {
  getCapabilities(): Promise<SpeechCapabilities>;
  /** Languages reported by the recognition service. Empty below API 33. */
  getSupportedLocales(): Promise<Array<SpeechLocale>>;
  /** Locales configured on the device. Used as a fallback below API 33. */
  getDeviceLocales(): Promise<Array<SpeechLocale>>;
  /** Android 13+: ask the service to download an on-device language model. */
  downloadLanguageModel(languageTag: string): Promise<boolean>;
  startListening(options: StartListeningOptions): Promise<void>;
  /** Ask for the final result of the current utterance. */
  stopListening(): void;
  /** Drop the current utterance without a final result. */
  cancelListening(): void;
  /**
   * Drop an interruption-listening session without emitting a cancelled event.
   * Used when playback ends and a normal session is about to take over.
   */
  cancelBargeIn(): void;
  /**
   * Drop the wake-word listening session without emitting a cancelled event.
   */
  cancelWake(): void;
}

export default TurboModuleRegistry.getEnforcing<Spec>('NativeSpeechToText');
