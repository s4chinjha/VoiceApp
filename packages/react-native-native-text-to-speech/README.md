# react-native-native-text-to-speech

Android text-to-speech TurboModule for React Native. It wraps
`android.speech.tts.TextToSpeech` with a typed JavaScript API for engine,
language, and voice discovery, speech rate and pitch, queued utterances, voice
previews, and progress events.

This package is Android-only. It does not include an iOS implementation and
does not depend on a backend or on any speech-recognition package.

## Requirements

- React Native 0.82 or newer (New Architecture / TurboModules)
- Android `minSdk 24` or newer
- At least one installed Android text-to-speech engine at runtime

## Installation

```bash
npm install react-native-native-text-to-speech
cd android
./gradlew assembleDebug
```

The package uses React Native autolinking and Codegen. No manual native
registration is needed. Its `codegenConfig` generates
`com.nativespeech.tts.specs.NativeTextToSpeechSpec`, and its Android package
class is `com.nativespeech.tts.TtsPackage`.

The library manifest contributes the `android.intent.action.TTS_SERVICE`
package-visibility query so Android 11+ can list installed engines.

## Usage

```ts
import {
  TextToSpeech,
  TtsEvents,
  onTtsEvent,
} from 'react-native-native-text-to-speech';

const subscription = onTtsEvent<{utteranceId: string}>(
  TtsEvents.completed,
  payload => console.log('finished', payload.utteranceId),
);

const state = await TextToSpeech.initialize();
if (state.success) {
  await TextToSpeech.setLanguage('en-IN');
  const voices = await TextToSpeech.getVoices('en-IN');
  if (voices[0]) {
    await TextToSpeech.setVoice(voices[0].name);
  }
  TextToSpeech.setSpeechRate(1.0);
  TextToSpeech.setPitch(1.0);
  await TextToSpeech.speak('Hello from Android text to speech.');
}

subscription.remove();
```

## API

The exported `TextToSpeech` facade delegates to the `NativeTextToSpeech`
TurboModule:

- `initialize(engineName = '')`: initialises an engine; empty string selects
  the system default. Resolves `TtsInitResult` with `success`, `engineName`,
  `defaultLanguageTag`, `defaultVoiceName`, `rate`, and `pitch`.
- `getEngines(): Promise<TtsEngine[]>`: installed engines with `name` and
  `label`.
- `getLanguages(): Promise<TtsLanguage[]>`: supported language tags, display
  names, voice counts, and `missingData`.
- `getVoices(languageTag = ''): Promise<TtsVoice[]>`: voices for a language,
  or all voices when the tag is empty. Each voice reports `name`, `languageTag`,
  `displayName`, `quality`, `latency`, `networkRequired`, `notInstalled`, and
  `isDefault`.
- `setLanguage(languageTag): Promise<TtsLanguageResult>`: returns `success`,
  `code` (`available`, `missing_data`, `not_supported`, or
  `not_initialized`), active `languageTag`, and `voiceName`.
- `setVoice(voiceName): Promise<TtsVoiceResult>`: selects an installed voice.
- `setSpeechRate(rate): void`: clamps rate to `0.1`–`4.0`.
- `setPitch(pitch): void`: clamps pitch to `0.3`–`3.0`.
- `speak(text, append = false): Promise<void>`: sends one utterance.
  `append = false` flushes the queue; `append = true` queues behind current
  speech.
- `previewVoice(voiceName, sampleText): Promise<void>`: plays a sample with a
  voice and restores the previous voice when the preview finishes or stops.
- `stop(): void`: stops playback and emits the stopped event.
- `restoreDefaults(): Promise<TtsSettings>`: resets rate, pitch, and voice to
  engine defaults and returns the resulting settings.
- `shutdown(): void`: shuts the engine down. The module also shuts down when
  the host is destroyed or invalidated.

Types are exported from the package root: `TtsInitResult`, `TtsEngine`,
`TtsLanguage`, `TtsVoice`, `TtsLanguageResult`, `TtsVoiceResult`,
`TtsSettings`, and the event payload types below.

Long text is not split by this package. Android caps one utterance at
`TextToSpeech.getMaxSpeechInputLength()` (about 4000 characters), so callers
should split long text into chunks and queue later chunks with
`speak(chunk, true)`.

## Events

Subscribe with `onTtsEvent<T>(event, handler)`, which returns a React Native
`EmitterSubscription`. Remove the subscription when it is no longer needed.

`TtsEvents` exports these names:

| Key | Event name | Payload |
| --- | --- | --- |
| `initialized` | `TextToSpeech:onTtsInitialized` | `{success: boolean; engineName: string; error: string}` |
| `started` | `TextToSpeech:onSpeechStarted` | `{utteranceId: string}` |
| `progress` | `TextToSpeech:onSpeechProgress` | `{utteranceId: string; start: number; end: number}` |
| `completed` | `TextToSpeech:onSpeechCompleted` | `{utteranceId: string}` |
| `stopped` | `TextToSpeech:onSpeechStopped` | `{utteranceId: string}` |
| `error` | `TextToSpeech:onTtsError` | `{utteranceId: string; code: string; message: string}` |
| `previewFinished` | `TextToSpeech:onPreviewFinished` | `{voiceName: string}` |

Before initialisation, `getEngines()` resolves with an empty array,
`setLanguage()` resolves with `success: false` and `code: "not_initialized"`,
and `setVoice()` resolves with `success: false`. `getLanguages()`, `getVoices()`,
`speak()`, `previewVoice()`, and `restoreDefaults()` reject with
`TTS_NOT_INITIALIZED`. Other error codes include `TTS_INIT_FAILED`,
`TTS_INIT_TIMEOUT`, `EMPTY_TEXT`, `TTS_ERROR`, `VOICE_NOT_FOUND`, and
`VOICE_SELECTION_FAILED`.

## Audio coordination

This package does not control speech recognition and has no dependency on any
speech-to-text package. If an app uses both, the host app should call
`TextToSpeech.stop()` before starting a normal microphone session or a
wake-listener session, and leave playback running for a barge-in interruption
monitor.

## Development

From the workspace root:

```bash
npx jest packages/react-native-native-text-to-speech/__tests__/TextToSpeech.test.ts --runInBand
cd android && ./gradlew :react-native-native-text-to-speech:compileDebugKotlin
```

The Gradle build runs Codegen and compiles the Kotlin module against the
generated spec.
