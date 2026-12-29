# react-native-native-speech-to-text

Android speech recognition TurboModule for React Native. It wraps
`android.speech.SpeechRecognizer` with a typed JavaScript API, continuous
restart handling, partial and final results, language discovery, language
detection, and quiet wake-listener sessions.

This package is Android-only. It does not include an iOS implementation and
does not depend on a backend.

## Requirements

- React Native 0.82 or newer (New Architecture / TurboModules)
- Android `minSdk 24` or newer
- An installed Android speech recognition service at runtime

## Installation

```bash
npm install react-native-native-speech-to-text
cd android
./gradlew assembleDebug
```

The package uses React Native autolinking and Codegen. No manual native
registration is needed. Its `codegenConfig` generates
`com.nativespeech.stt.specs.NativeSpeechToTextSpec`, and its Android package
class is `com.nativespeech.stt.SpeechPackage`.

The library manifest contributes the `RECORD_AUDIO` permission and the
`android.speech.RecognitionService` package-visibility query. The app still
has to request `RECORD_AUDIO` at runtime before starting capture.

## Usage

```ts
import {
  SpeechToText,
  SpeechEvents,
  onSpeechEvent,
} from 'react-native-native-speech-to-text';

const capabilities = await SpeechToText.getCapabilities();

const subscription = onSpeechEvent<{text: string}>(
  SpeechEvents.partialResult,
  payload => console.log(payload.text),
);

await SpeechToText.startListening({
  languageTag: 'en-IN',
  partialResults: true,
  preferOffline: false,
  useOnDevice: false,
  continuous: true,
  languageDetection: true,
  languageDetectionAllowedLanguages: ['en-IN', 'hi-IN'],
  bargeIn: false,
  keepAlive: false,
});

SpeechToText.stopListening();
subscription.remove();
```

## API

The exported `SpeechToText` facade delegates to the `NativeSpeechToText`
TurboModule:

- `getCapabilities(): Promise<SpeechCapabilities>` reports service and
  on-device availability, language-query support, permission state, API level,
  and service package names.
- `getSupportedLocales(): Promise<SpeechLocale[]>` returns languages reported
  by the recognition service. It returns an empty array below Android 13.
- `getDeviceLocales(): Promise<SpeechLocale[]>` returns device locales as a
  fallback below Android 13.
- `downloadLanguageModel(languageTag): Promise<boolean>` asks Android 13+ to
  download an on-device language model and resolves `true` on success.
- `startListening(options): Promise<void>` starts a session. Options are:
  - `languageTag`: BCP-47 tag; empty string lets the engine decide.
  - `partialResults`: emit partial transcripts while speaking.
  - `preferOffline`: prefer offline recognition.
  - `useOnDevice`: use the on-device recogniser when available.
  - `continuous`: restart after an utterance ends.
  - `languageDetection`: ask Android 14+ to detect and switch languages.
  - `languageDetectionAllowedLanguages`: allowed tags for detection.
  - `bargeIn`: mark the session as the interruption monitor used while TTS
    plays; the host app leaves playback running for this session.
  - `keepAlive`: keep a continuous session waiting quietly through recoverable
    no-match and timeout errors.
- `stopListening(): void` asks for the final result of the current utterance.
- `cancelListening(): void` drops the current utterance without a final result.
- `cancelBargeIn(): void` drops an interruption monitor without emitting a
  cancelled event.
- `cancelWake(): void` drops a wake-listener session without emitting a
  cancelled event.

Types are exported from the package root: `SpeechCapabilities`, `SpeechLocale`,
`StartListeningOptions`, and the event payload types below.

## Events

Subscribe with `onSpeechEvent<T>(event, handler)`, which returns a React Native
`EmitterSubscription`. Remove the subscription when it is no longer needed.

`SpeechEvents` exports these names:

| Key | Event name | Payload |
| --- | --- | --- |
| `ready` | `SpeechToText:onSpeechStart` | none |
| `speechDetected` | `SpeechToText:onSpeechDetected` | none |
| `endOfSpeech` | `SpeechToText:onSpeechEnd` | none |
| `partialResult` | `SpeechToText:onPartialResult` | `{text: string}` |
| `finalResult` | `SpeechToText:onFinalResult` | `{text: string; confidence: number; languageTag: string}` |
| `cancelled` | `SpeechToText:onSpeechCancelled` | none |
| `error` | `SpeechToText:onSpeechError` | `{code: string; message: string}` |
| `volume` | `SpeechToText:onVolumeChanged` | `{rms: number}` |

`startListening()` rejects with Android-specific error codes such as
`PERMISSION_DENIED`, `SERVICE_UNAVAILABLE`, `ON_DEVICE_UNAVAILABLE`,
`CLIENT_ERROR`, and recogniser error names.

## Audio coordination

This package does not control text-to-speech and has no dependency on any TTS
package. The host app decides when playback must stop:

- stop playback before a normal listening session or a wake-listener session;
- leave playback running for a `bargeIn: true` interruption monitor.

The two sets of speech packages can therefore be used independently or
together.

## Development

From the workspace root:

```bash
npx jest packages/react-native-native-speech-to-text/__tests__/SpeechToText.test.ts --runInBand
cd android && ./gradlew :react-native-native-speech-to-text:compileDebugKotlin
```

The Gradle build runs Codegen and compiles the Kotlin module against the
generated spec.
