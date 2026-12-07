# Voice App

A bare React Native Android app for speech recognition and text-to-speech. The UI is
TypeScript and React Native. All audio work is done by Kotlin TurboModules that wrap
the Android platform APIs (`SpeechRecognizer` and `TextToSpeech`).

There is no Expo, no cloud transcription, no backend, no database, and no third-party
speech library. The app only uses what is installed on the device.

## Verification status

This is important, so it is stated up front.

Verified on this machine:

- React Native codegen ran against both spec files and produced
  `NativeSpeechToTextSpec.java` and `NativeTextToSpeechSpec.java` successfully.
- `tsc --noEmit` passed with zero errors, using the real React Navigation 7.5.3 /
  7.22.1 type declarations.
- The unit tests passed (`7 passed`). They were run against the pure utility
  modules with a Node-only Jest transform, because the only installed Jest on this
  machine was 30.x while the project pins Jest 29 to match React Native 0.88.1's
  preset. The test code itself does not depend on React Native.
- The Kotlin speech/TTS managers, modules and packages compiled with Kotlin 2.2.0
  against the real generated specs, the React Native 0.88.1 `react-android` AAR and
  the Android 36 `android.jar`.
- `MainApplication.kt` compiled against React Native 0.88.1 plus stubs for the two
  classes the React Native Gradle Plugin generates at build time
  (`ReactNativeApplicationEntryPoint`, `PackageList`).

Not performed:

- No Gradle build, APK, Android Studio build, emulator run or physical-device run
  was performed while writing this project.
- No speech or TTS behaviour was observed at runtime. Runtime accuracy depends on
  the recognition service and TTS engine installed on the device.

Run the commands below yourself to build and test on your device.

## Requirements

- Node.js 22.11 or newer
- JDK 17 or newer (JDK 21 works)
- Android SDK with:
  - Platform 37 (`compileSdk 37`)
  - Build-Tools 37.0.0
  - NDK 27.1.12297006
- A device or emulator with:
  - a speech recognition service (usually the Google app / Google Speech Services)
  - at least one text-to-speech engine (usually Google Text-to-Speech)

A bare AOSP emulator image without Google Play services often has no recognition
service. `SpeechRecognizer.isRecognitionAvailable()` will then return `false`, and
the app will say so instead of pretending to listen.

## Quick start

```bash
cd VoiceApp
npm install
npm start
```

In a second terminal:

```bash
cd VoiceApp
npx react-native run-android
```

The first Gradle build runs React Native codegen, compiles the Kotlin TurboModules,
and builds the debug APK. It can take a while on a small machine.

If Metro serves a stale bundle:

```bash
npm start -- --reset-cache
```

## Project layout

```
VoiceApp/
├── App.tsx                         # SafeAreaProvider + NavigationContainer
├── index.js                        # AppRegistry entry point
├── app.json                        # component name: VoiceApp
├── package.json                    # deps, scripts, codegenConfig
├── jest.config.js                  # @react-native/jest-preset
├── tsconfig.json
├── babel.config.js
├── metro.config.js
├── __tests__/
│   └── utils.test.ts               # pure utility tests
├── src/
│   ├── native/
│   │   ├── NativeSpeechToText.ts   # codegen spec + types
│   │   ├── NativeTextToSpeech.ts   # codegen spec + types
│   │   ├── SpeechToText.ts         # typed JS facade + event names
│   │   └── TextToSpeech.ts         # typed JS facade + event names
│   ├── hooks/
│   │   ├── useSpeechToText.ts      # speech state machine
│   │   └── useTextToSpeech.ts      # TTS state machine
│   ├── screens/
│   │   ├── SpeechToTextScreen.tsx
│   │   └── TextToSpeechScreen.tsx
│   ├── navigation/
│   │   ├── AppNavigator.tsx
│   │   └── BottomTabNavigator.tsx
│   ├── components/
│   │   ├── Screen.tsx              # safe-area scroll frame
│   │   ├── Button.tsx
│   │   ├── StatusPill.tsx
│   │   ├── SectionCard.tsx         # plain titled group, no card styling
│   │   ├── OptionSheet.tsx         # searchable bottom sheet
│   │   ├── SelectField.tsx
│   │   ├── LanguageSelector.tsx
│   │   ├── VoiceSelector.tsx
│   │   ├── SettingsSlider.tsx      # PanResponder slider, no dependency
│   │   ├── MicrophoneButton.tsx
│   │   ├── TextInputArea.tsx
│   │   ├── ErrorBanner.tsx
│   │   └── ProgressBar.tsx
│   ├── types/
│   │   ├── speech.ts
│   │   └── tts.ts
│   ├── utils/
│   │   ├── numbers.ts              # clamp / step / ratio
│   │   ├── text.ts                 # long-text chunking for TTS
│   │   └── clipboard.ts            # RN Clipboard wrapper
│   └── theme/
│       └── theme.ts                # colors, spacing, radii, font sizes
└── android/
    ├── build.gradle                # RN 0.88.1 versions
    ├── settings.gradle             # plain React Native, no Expo plugin
    ├── gradle.properties
    └── app/
        ├── build.gradle            # namespace/applicationId com.voiceapp
        ├── proguard-rules.pro
        └── src/main/
            ├── AndroidManifest.xml
            ├── res/values/strings.xml
            └── java/com/voiceapp/
                ├── MainActivity.kt
                ├── MainApplication.kt
                ├── audio/
                │   └── AudioSessionCoordinator.kt
                ├── speech/
                │   ├── SpeechRecognizerManager.kt
                │   └── SpeechToTextModule.kt
                ├── tts/
                │   ├── TextToSpeechManager.kt
                │   └── TextToSpeechModule.kt
                └── packages/
                    ├── SpeechPackage.kt
                    └── TtsPackage.kt
```

## Architecture

```
Screens
  │  useSpeechToText / useTextToSpeech
  ▼
Typed JS facades  (src/native/SpeechToText.ts, TextToSpeech.ts)
  │  TurboModuleRegistry.getEnforcing(...)
  ▼
Codegen-generated specs
  │  NativeSpeechToTextSpec / NativeTextToSpeechSpec
  ▼
Kotlin TurboModules
  │  SpeechToTextModule / TextToSpeechModule
  ▼
Kotlin managers
  │  SpeechRecognizerManager / TextToSpeechManager
  ▼
Android platform
   android.speech.SpeechRecognizer
   android.speech.tts.TextToSpeech
```

React Native 0.82 and newer are New Architecture only. The native modules are
therefore real TurboModules:

- `package.json` contains `codegenConfig`.
- `src/native/Native*.ts` declares the contract.
- The React Native Gradle Plugin generates the Java spec classes during the build.
- The Kotlin modules extend the generated spec classes, so a TypeScript/Kotlin
  mismatch becomes a compile-time error instead of a runtime crash.

Native events are sent with `ReactContext.emitDeviceEvent()` and received with
`DeviceEventEmitter`. This is a public React Native API that works in bridgeless
mode. Event names are defined once in the two facade files.

`AudioSessionCoordinator` is the single arbitration point for the microphone:

- before speech recognition starts, it stops any TTS playback;
- it records who owns the microphone (`SPEECH_RECOGNIZER` or `WAKE_WORD`);
- the future wake-word component can claim `WAKE_WORD` without changing the speech
  screen or the recogniser manager.

## How discovery works

### Speech recognition languages

`SpeechRecognizerManager.getCapabilities()` reports:

- whether any recognition service is available;
- whether an on-device recogniser is available (API 31+);
- whether the installed Android version can enumerate languages (API 33+);
- whether `RECORD_AUDIO` is granted;
- the API level and the discovered service class names.

On Android 13 (API 33) and newer, `getSupportedLocales()` calls
`SpeechRecognizer.checkRecognitionSupport()` and maps the result:

- `installedOnDeviceLanguages` → installed on-device models;
- `supportedOnDeviceLanguages` + `pendingOnDeviceLanguages` → downloadable;
- `onlineLanguages` → network recognition.

On Android 12 and older there is no public API to list recogniser languages. The
screen does not show a language picker: the app sends the device's first locale as
a hint, and the recogniser decides what it actually supports and returns the script
it actually produces (for example Devanagari for Hindi). The native module still
exposes `getDeviceLocales()` and `getSupportedLocales()` for a future screen.

### Text-to-speech engines, languages and voices

`TextToSpeechManager` reads everything from the initialised engine:

- `getEngines()` lists installed engines. The manifest `<queries>` entry for
  `android.intent.action.TTS_SERVICE` is required for this on Android 11+.
- `getLanguages()` uses `getAvailableLanguages()`, falling back to the locales in
  `getVoices()` when an engine does not populate the language set.
- `getVoices(tag)` reports name, locale, quality, latency, network requirement and
  whether the voice is listed but not installed
  (`KEY_FEATURE_NOT_INSTALLED`).
- `setLanguage()` returns `available`, `missing_data` or `not_supported`, which the
  UI explains instead of silently failing.

Voice gender is not exposed by Android, so it is not displayed or invented.

## Permissions

`android/app/src/main/AndroidManifest.xml` declares:

- `android.permission.RECORD_AUDIO` — requested at runtime before the first
  recognition session.
- `android.permission.INTERNET` — needed by online recognition and the dev bundle.

Package visibility queries:

- `android.speech.RecognitionService` — lets the app see recognition services.
- `android.intent.action.TTS_SERVICE` — lets `TextToSpeech.getEngines()` see engines.

No storage, contacts, location or background-service permissions are requested.

## Scripts

```bash
npm start              # Metro
npm run android        # react-native run-android
npm run typecheck      # tsc --noEmit
npm test               # Jest
npm run lint           # ESLint
npm run clean:android  # ./gradlew clean
```

Gradle directly:

```bash
cd android
./gradlew assembleDebug
./gradlew installDebug
```

`assembleDebug` requires `npm install` to have been run at the project root first,
because codegen and autolinking read `node_modules`.

## Android build configuration

The versions match the official React Native 0.88.1 template:

| Setting | Value |
| --- | --- |
| `compileSdk` | 37 |
| `targetSdk` | 36 |
| `minSdk` | 24 |
| Build-Tools | 37.0.0 |
| NDK | 27.1.12297006 |
| Kotlin | 2.2.0 |
| Gradle | 9.4.1 |
| Java | 17 bytecode target |

Release builds currently reuse the debug keystore, which is fine for local testing
but must be replaced with your own keystore before publishing.

`gradle.properties` is tuned for a small machine:

```properties
org.gradle.jvmargs=-Xmx1536m -XX:MaxMetaspaceSize=512m
org.gradle.workers.max=2
reactNativeArchitectures=arm64-v8a,x86_64
```

`arm64-v8a` covers modern phones; `x86_64` covers emulators. Add
`armeabi-v7a` or `x86` only if you need older hardware or older emulator images.

If the build is killed for memory, lower `org.gradle.jvmargs` or build one ABI:

```bash
cd android
./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a
```

## What the two screens do

### Speech to Text

- Starts and stops `SpeechRecognizer` through the TurboModule.
- Shows partial text while speaking.
- Appends final utterances to the transcript.
- Preserves the returned script; it does not transliterate.
- Provides copy and clear actions.
- Explains missing service, missing permission and recogniser errors.
- Shows an RMS volume bar while listening.

The screen deliberately has no language picker and no settings block. The module
still accepts a language tag and the on-device, partial-result and continuous
flags; they use their defaults until a screen exposes them again.

### Text to Speech

- Lists engines, languages and voices reported by the installed engine.
- Shows quality, latency, network requirement and "not installed" badges.
- Previews a voice with a short sample, then restores the previous voice.
- Adjusts speech rate and pitch.
- Speaks, stops and resets to engine defaults.
- Splits long text into chunks below Android's ~4000-character utterance limit and
  queues them with `QUEUE_ADD`.
- Shows word-level progress when the engine emits range events.

## Honest limitations

These are Android platform limits, not unfinished UI:

1. **Recognition quality and script are engine-defined.** The app displays exactly
   what `SpeechRecognizer` returns. Punctuation, capitalisation and script are not
   normalised.
2. **Languages cannot be enumerated below Android 13.** The screen sends the
   device's first locale as a hint; there is no picker on the current UI.
3. **On-device language models are engine-managed.** The native module can request
   a model download on API 33+, but the current screen does not expose that action.
4. **Continuous listening is emulated.** `SpeechRecognizer` has no continuous mode,
   so the manager restarts after each utterance. The module supports it, but the
   current screen starts one session per tap.
5. **TTS pause/resume does not exist.** `TextToSpeech` can stop, but it cannot pause
   and resume an utterance. The UI offers Stop only.
6. **Voice gender is not exposed.** The voice list shows name, locale, quality,
   latency, network requirement and installed state; no gender is invented.
7. **"Supported" and "installed" are different.** An engine can support a locale
   while its voice data is missing; the UI says so and points to Android's TTS
   settings.
8. **Word-level progress is optional.** Some engines never call `onRangeStart`, so
   the progress bar can stay at zero during playback.
9. **No audio is saved.** There is no recording file, database, history or backend.
10. **A device without a recognition service cannot use speech-to-text.** This is
    common on bare AOSP emulator images.
11. **No always-on wake word.** The current app only listens after the user taps the
    microphone. The extension point is documented below.

## Future wake-word component

Wake-word detection is intentionally not implemented. The architecture leaves room
for it:

1. A future Kotlin component claims the microphone:

   ```kotlin
   AudioSessionCoordinator.beforeMicrophoneCapture(
       AudioSessionCoordinator.MicOwner.WAKE_WORD,
   )
   ```

2. It releases it before starting `SpeechRecognizerManager`:

   ```kotlin
   AudioSessionCoordinator.releaseMicrophone(
       AudioSessionCoordinator.MicOwner.WAKE_WORD,
   )
   ```

3. Because the coordinator already stops TTS before capture and exposes
   `currentOwner()`, the wake-word detector and the recogniser cannot both hold the
   microphone by accident.

An always-on detector would also need a foreground service, a persistent
notification, battery-usage handling and RECORD_AUDIO while in the background. None
of that is included or requested here.

## Troubleshooting

**"No speech recognition service is installed or enabled"**

Check that the device has the Google app / Google Speech Services. On an emulator,
use a system image with Google Play services and sign in. Verify:

```bash
adb shell pm list packages | grep -i speech
```

**Recognition uses the wrong language**

The screen has no language picker, so it sends the device's first locale. Change the
device language in Android settings, or expose the language field in
`SpeechToTextScreen` again — the hook and the native module already support it.

**The language list is empty**

On Android 13+, the service may refuse `checkRecognitionSupport()`. The current
screen does not display the list; it falls back to the device locale.

**No TTS engines appear**

Install or enable a TTS engine (Settings → System → Languages & input → Text-to-speech
output). The `<queries>` entry is already present; the engine itself must be installed.

**Metro cannot connect / cleartext HTTP blocked**

Debug builds set `android:usesCleartextTraffic="true"` in
`android/app/src/debug/AndroidManifest.xml`. Release builds do not.

**Gradle runs out of memory**

This machine has limited free RAM. Use `-PreactNativeArchitectures=arm64-v8a` or lower
`org.gradle.jvmargs`. Do not run other heavyweight builds at the same time.

**Blank screen after launch**

Check that `getMainComponentName()` in `MainActivity.kt`, `app.json`, and the
`AppRegistry.registerComponent` call in `index.js` all use `VoiceApp`.

## Dependencies

Runtime:

- `react` 19.3.0
- `react-native` 0.88.1
- `@react-navigation/native` 7.5.3
- `@react-navigation/bottom-tabs` 7.22.1
- `react-native-screens` 4.31.0
- `react-native-safe-area-context` 5.11.1

Nothing else is needed for speech, TTS, sliders, icons or clipboard. Sliders use
`PanResponder`; icons are text glyphs; clipboard uses React Native's built-in
`Clipboard` behind one small wrapper so it can be replaced in one file if a future
React Native removes it.

## Notes for maintainers

- Change the native contract in `src/native/Native*.ts` first. Gradle regenerates the
  spec and the Kotlin module stops compiling if it does not match.
- Event names live in `src/native/SpeechToText.ts` and
  `src/native/TextToSpeech.ts`. Keep the Kotlin constants in sync.
- `SpeechRecognizer` must be created, started, stopped and destroyed on the main
  thread. The manager posts every public operation to the main looper.
- Only one recognition session may exist at a time. `AudioSessionCoordinator` and
  the manager's own restart logic enforce that.
- Long TTS text is chunked in TypeScript (`splitForSpeech`) and queued with
  `append = true`. Do not send a single string longer than
  `TextToSpeech.getMaxSpeechInputLength()`.
