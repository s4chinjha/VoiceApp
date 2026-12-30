# Voice App

A bare React Native Android app that works as a voice assistant: speak into the
microphone, the text goes to a small Go backend, Gemini answers, and the reply is
read aloud. The UI is TypeScript and React Native. All audio work is done by
two local React Native packages under `packages/`, each containing a Kotlin
TurboModule that wraps an Android platform API (`SpeechRecognizer` and
`TextToSpeech`).

There is no Expo, no cloud transcription, and no third-party speech library. The app
uses the speech and TTS engines installed on the device. The only server is the
Gemini proxy in `backend/`, so the API key never ships in the APK.

## Verification status

This is important, so it is stated up front.

Verified on this machine:

- Both package Codegen configs ran against their spec files and produced
  `com.nativespeech.stt.specs.NativeSpeechToTextSpec` and
  `com.nativespeech.tts.specs.NativeTextToSpeechSpec` successfully.
  `:react-native-native-speech-to-text:compileDebugKotlin` and
  `:react-native-native-text-to-speech:compileDebugKotlin` both passed.
- `tsc --noEmit` passed with zero errors, using the real React Navigation 7.5.3 /
  7.22.1 type declarations.
- The unit tests passed (`108 passed` in 13 suites): the pure utility modules, the
  wake-word parser, the sentence streamer, the server-sent-event parser, the
  chat client (with `fetch` and `XMLHttpRequest` mocked), the utterance joiner,
  the silence decision, the interruption/echo rules, the language helpers, the
  assistant-screen check for the removed language controls and voice preview,
  the TTS engine picker and voice helpers, the per-language voice memory hook,
  the two package facade suites, and the `useSpeechToText` test for
  `beforeCapture` ordering. No network is used by the tests.
- The Voice Assistant screen no longer renders the language chip row or the
  detected-language note. It has a voice picker with preview, and remembers the
  chosen voice per reply language while the app is running. The Text to Speech
  engine picker shows a separate system-default row that does not repeat the
  current engine's package name.
- On the SM-E156B (Android 16), the Assistant screen showed the voice picker for
  `en-IN`, the picker listed installed voices, `Preview` produced audio through
  Google TTS, selecting `en-AU-language` updated the field, and restarting the app
  returned to the default voice.
- The Go backend built, its 23 tests passed, and live `POST /chat` calls returned
  English and Hindi replies from Gemini using `gemini-3.5-flash-lite`.
- A live `POST /chat/stream` call returned Gemini's chunks incrementally; the
  first text arrived after about one second and every event was flushed before
  the next one.
- The Android JavaScript bundle built with Metro. `npx react-native config`
  autolinked both packages, and the generated `PackageList.java` contains
  `com.nativespeech.stt.SpeechPackage` and `com.nativespeech.tts.TtsPackage`.
- Both package Android library modules compiled with Kotlin 2.2.0 against the
  generated specs, the React Native 0.88.1 `react-android` AAR, and the Android
  build SDK.
- `./gradlew :app:compileDebugKotlin` passed after removing manual package
  registration from `MainApplication.kt` and after removing the app's duplicate
  package-visibility queries from its manifest.
- After the wake-word changes, `./gradlew :app:compileDebugKotlin` passed and
  the regenerated spec contains `keepAlive` in `startListening` and
  `cancelWake()`. A fresh debug APK was built and installed on the physical
  SM-E156B; Metro served the matching JavaScript bundle.
- The wake word was renamed to `Siri` with updated parser tests, UI labels and
  documentation. The parser tests cover `Siri`, `Hey Siri`, trailing questions,
  longer words and rejection of the previous wake word. The Step 7 device check
  below was run before the rename, so spoken `Siri` activation and the renamed
  labels have not yet been rechecked on hardware.
- `./gradlew :app:assembleDebug` passed earlier in the project, and that APK was
  installed on a physical SM-E156B (Android 16), where the assistant loop has been
  used across several hands-free turns.
- **Step 6 device check (SM-E156B, Android 16, 29 Dec 2026):** the Assistant
  recognised the spoken question "what is the capital of France", showed the
  streamed reply "The capital of France is Paris.", and Google TTS played the
  reply through the phone speaker (`AudioTrack` delivered 56,120 frames, about
  2.4 s). The interruption monitor opened 700 ms into playback and was cancelled
  when playback ended without interrupting the reply. The measured gap from the
  final transcript to the first TTS audio was about 6.3 s on that turn: 2 s of
  fixed silence wait, about 3.9 s for the backend/Gemini first reply, and about
  0.4 s for voice setup and synthesis.
- **Step 7 device check (SM-E156B, Android 16, 29 Dec 2026, before the rename):**
  the Assistant launched with the wake switch on by default, a waiting status
  and wake helper text. The wake listener restarted quietly through repeated
  `SPEECH_TIMEOUT` / `NO_SPEECH_DETECTED` / `SERVER_DISCONNECTED` results every
  5–6 seconds with no error banner and no failure-cap stop. Saying the wake word
  and then asking a follow-up question produced the reply
  `This is twenty twenty-four.`, and the screen returned to the waiting state.
  Logs showed TTS synthesis for the `Hey` cue after the wake final, and Google TTS
  played the replies. Switching the wake switch off cancelled the recogniser and
  stopped wake restarts; switching it back on resumed them. Switching to the
  Text to Speech tab logged `onCancel` and `onMicrophoneCloseRequested` with no
  new session until returning to Assistant. Sending the app to the background
  also closed the microphone and returned to wake listening in the foreground.
- **Manual controls after Step 7:** tapping `Mic` while wake was on cancelled
  the wake session and opened a normal recognition session; `Stop` worked, and
  with wake off the mic opened normally and `Stop` returned to `Ready` without
  restarting wake listening.
- `MainApplication.kt` compiles against React Native 0.88.1 and the generated
  `PackageList` with both packages autolinked.

Not performed / known issues:

- **Package extraction hardware gap:** no debug APK was installed or exercised on
  the physical device after extracting the packages. The build, Codegen,
  autolinking, TypeScript, Jest, lint, bundle, and Go test checks passed; the
  device checks listed above were run earlier against the in-app native modules.

- Only a short, single-sentence reply was played on the device, so progressive
  audio across multiple sentences was not observed; the streaming parser and
  sentence queue are covered by unit tests.
- Talking over the reply has not been tried with a human voice on the device. The
  echo filter is unit-tested, and the monitor did hear a speech start from the
  phone's own speaker during the reply without interrupting it, but barge-in
  itself is not yet confirmed on hardware.
- **Known Step 6 issue:** when wake mode is off, a reply still returns to
  hands-free listening as before. If the user stays silent, repeated
  `ERROR_NO_MATCH` restarts can leave the screen showing "No speech was
  recognised." When wake mode is on, the app returns to waiting for `Siri`
  instead and this message does not appear.
- **Step 7 hardware gap:** the pure parser handles `"Siri, <question>"` in one
  utterance, but that path has not been confirmed on the physical device yet.
  In one device attempt before the rename the recogniser stopped after the wake
  word (about 0.8 s of speech), so the cue played and the following question was
  captured as a separate utterance. In the next one-breath attempt the recogniser
  reported `onStartOfSpeech` / `onEndOfSpeech` but returned an empty final result
  and `NO_SPEECH_DETECTED`, so no wake event reached JavaScript. Earlier two-step
  output also showed recogniser word order (`2 + 2 what is`), which the app sent
  exactly as returned.
- **Step 7 audio cue evidence:** TTS synthesis for the `Hey` cue was logged right
  after wake detection, but audible playback was not independently recorded or
  measured.
- **Step 7 test gap:** before the package extraction, the hook flow in
  `useSpeechToText` / `useVoiceAssistant` had no hook-level Jest test. The new
  `speechPackageCoordination.test.tsx` covers `beforeCapture` ordering for normal,
  wake, and barge-in sessions; the full assistant turn flow still relies on UI
  state and device logs.
- No emulator run happened. Some recognition services behave differently there.

Run the commands below yourself to build and test on your device.

## Requirements

- Node.js 22.11 or newer
- JDK 17 or newer (JDK 21 works)
- Go 1.25 or newer and a Gemini API key for `backend/`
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

Start the backend first, in its own terminal:

```bash
cd VoiceApp/backend
cp .env.example .env
# put your key in .env
go run .
```

Then the app:

```bash
cd VoiceApp
npm install
npm start
```

In a third terminal:

```bash
cd VoiceApp
npx react-native run-android
```

The backend defaults to `:8080`; see `backend/README.md` for models and curl tests.
The app currently points at `http://127.0.0.1:8080`, which is the phone itself.
For a physical device over USB, forward the backend port once per connection:

```bash
adb reverse tcp:8080 tcp:8080
```

Then the phone can reach the Go server with Wi-Fi off. For an emulator, change
`BACKEND_BASE_URL` in `src/config.ts` to `http://10.0.2.2:8080`. For a physical
device over Wi-Fi, use the computer's LAN address, for example
`http://192.168.1.20:8080`, with both on the same network.

The first Gradle build runs React Native codegen for both packages, compiles the
Kotlin TurboModules, and builds the debug APK. It can take a while on a small
machine.

A change to either package's `src/Native*.ts` spec or its Kotlin modules needs a
new APK. Reloading the JavaScript bundle is not enough; the old APK does not have
the new native methods.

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
├── package.json                    # deps, scripts, workspaces
├── jest.config.js                  # @react-native/jest-preset
├── tsconfig.json
├── babel.config.js
├── metro.config.js
├── __tests__/
│   ├── utils.test.ts               # pure utility and sentence-stream tests
│   ├── sse.test.ts                 # server-sent-event parser tests
│   ├── bargeIn.test.ts             # interruption / echo decisions
│   ├── wakeWord.test.ts            # "Siri" wake-word matcher tests
│   ├── language.test.ts            # language mode and voice-language rules
│   ├── assistantScreen.test.tsx    # assistant-screen controls and voice preview
│   ├── ttsEngines.test.ts          # engine picker rows
│   ├── ttsVoices.test.ts           # voice choice and preview sample
│   ├── voiceMemory.test.tsx        # per-language voice memory
│   ├── chat.test.ts                # chat and stream clients, network mocked
│   └── speechPackageCoordination.test.tsx  # beforeCapture ordering
├── packages/
│   ├── react-native-native-speech-to-text/
│   │   ├── package.json            # codegenConfig: NativeSpeechToTextSpecs
│   │   ├── README.md
│   │   ├── LICENSE
│   │   ├── __tests__/
│   │   │   └── SpeechToText.test.ts
│   │   ├── src/
│   │   │   ├── NativeSpeechToText.ts  # codegen spec + types
│   │   │   ├── SpeechToText.ts        # typed facade + event names
│   │   │   └── index.ts
│   │   └── android/
│   │       ├── build.gradle
│   │       └── src/main/
│   │           ├── AndroidManifest.xml
│   │           └── java/com/nativespeech/stt/
│   │               ├── AudioSessionCoordinator.kt
│   │               ├── SpeechRecognizerManager.kt
│   │               ├── SpeechToTextModule.kt
│   │               └── SpeechPackage.kt
│   └── react-native-native-text-to-speech/
│       ├── package.json            # codegenConfig: NativeTextToSpeechSpecs
│       ├── README.md
│       ├── LICENSE
│       ├── __tests__/
│       │   └── TextToSpeech.test.ts
│       ├── src/
│       │   ├── NativeTextToSpeech.ts  # codegen spec + types
│       │   ├── TextToSpeech.ts        # typed facade + event names
│       │   └── index.ts
│       └── android/
│           ├── build.gradle
│           └── src/main/
│               ├── AndroidManifest.xml
│               └── java/com/nativespeech/tts/
│                   ├── TextToSpeechManager.kt
│                   ├── TextToSpeechModule.kt
│                   └── TtsPackage.kt
├── backend/
│   ├── main.go                     # Gemini client, HTTP server, shutdown
│   ├── chat.go                     # /chat, /chat/stream and /healthz
│   ├── chat_test.go                # handler tests, stub model, no network
│   └── README.md                   # how to run and test the server
├── src/
│   ├── config.ts                   # backend base URL
│   ├── api/
│   │   └── chat.ts                 # /chat + /chat/stream with timeout and abort
│   ├── hooks/
│   │   ├── useSpeechToText.ts      # speech state machine, wake + interruption sessions
│   │   ├── useTextToSpeech.ts      # TTS state machine
│   │   └── useVoiceAssistant.ts    # wake → cue → question → reply → interrupt
│   ├── screens/
│   │   ├── SpeechToTextScreen.tsx  # the assistant screen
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
│   │   ├── tts.ts
│   │   └── assistant.ts            # assistant phases and labels
│   ├── utils/
│   │   ├── numbers.ts              # clamp / step / ratio
│   │   ├── text.ts                 # utterance joining / sentence streaming
│   │   ├── sse.ts                  # server-sent-event parser
│   │   ├── silence.ts              # wait / finalise / send after silence
│   │   ├── bargeIn.ts              # interruption and echo decisions
│   │   ├── wakeWord.ts             # "Siri" detection and trailing question
│   │   ├── language.ts             # mode, detection and voice-language rules
│   │   ├── ttsEngines.ts           # engine picker rows
│   │   ├── ttsVoices.ts            # voice choice and preview sample
│   │   └── clipboard.ts            # RN Clipboard wrapper
│   └── theme/
│       └── theme.ts                # colors, spacing, radii, font sizes
├── docs/superpowers/plans/
│   ├── 2026-12-29-wake-word-siri.md          # Step 7 design notes
│   └── 2026-12-29-native-speech-packages.md  # package extraction plan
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
                └── MainApplication.kt
```

## Architecture

```
Screens
  │  useVoiceAssistant → useSpeechToText / useTextToSpeech
  ▼
Typed JS facades  (packages/.../src/SpeechToText.ts, TextToSpeech.ts)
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

The assistant turn runs above those layers:

```
waiting for wake → keepAlive SpeechRecognizer session → "Siri" detected
                 → cancel wake quietly → speak "Hey" → wait for cue to finish
                 → trailing question, or one normal listening turn
                 → POST /chat/stream (Go backend, with language)
                 → Gemini streams the reply → on-screen text grows
                 → each finished sentence is queued to TextToSpeech
                 → a second session listens for an interruption while it plays
                 → wake enabled: return to waiting for "Siri"
                   wake off: listening resumes after the reply

tap mic → continuous SpeechRecognizer → text accumulates
        → 2 s of silence → POST /chat/stream (Go backend, with language)
        → Gemini streams the reply → on-screen text grows
        → each finished sentence is queued to TextToSpeech
        → a second session listens for an interruption while it plays
```

`useVoiceAssistant` owns the turn. It starts the recogniser in continuous mode,
accumulates finals, and runs a 2-second timer that every partial result, speech
start and end-of-speech resets. When the timer fires it asks the recogniser for
the final of any open utterance, then sends one request. The listening session is
cancelled before the request so the recogniser is not competing with the reply.
Stop ends the loop, aborts the request, stops playback, or finalises and sends
what was heard. Only one request is kept; a new turn cancels the previous one.

The wake listener is a separate continuous recogniser session with `keepAlive:
true`. Its events go to an `onWake` callback instead of changing the transcript
or listening status. `src/utils/wakeWord.ts` matches a whole Latin `siri` token
at the start of the final result, with an optional greeting such as `hey`, and
returns any trailing words as the question. Non-matching finals are ignored while
the native session continues. When the wake word matches, `cancelWake()` drops the
session quietly, the existing TTS engine says `Hey`, and the cue-completion effect
either sends the trailing question or opens one normal listening turn. After the
reply, wake-enabled mode returns to waiting for `Siri`; wake-off mode keeps the
previous hands-free behavior. The listener runs only when the Assistant tab is
focused, the app is in the foreground, the wake switch is on, and no turn is
active. Leaving the tab or backgrounding the app releases the microphone and
cancels a pending cue.

While the reply is read aloud, a second listening session starts after 700 ms.
It uses `bargeIn: true`. `useVoiceAssistant` passes `stopTts` as
`useSpeechToText`'s `beforeCapture` callback, which runs for normal and wake
sessions but is skipped for the barge-in monitor so playback keeps running. The
recogniser hears the reply
through the speaker as well as the user, so `src/utils/bargeIn.ts` compares each
partial result with the reply text. Two different words that are not in the reply
count as an interruption; so does a short command such as "stop", "wait", "no",
"रुको" or "नहीं". Anything else is treated as the app's own voice and ignored. On
a genuine interruption the old stream is aborted and playback stops, and the
monitor session becomes the next listening turn without losing the words it has
already heard. When playback ends normally the monitor is cancelled and a fresh
session starts.

The reply is streamed. `/chat/stream` sends server-sent events, the phone reads
them through React Native's `XMLHttpRequest` (its `fetch` cannot stream a body),
and `createSentenceStream` cuts the text at `.`, `!`, `?`, the Hindi danda `।`
and newlines. A full stop is held back when it might be a decimal, so `3.5` is
read as one number. Each sentence is queued with `QUEUE_ADD`, so speaking starts
as soon as the first sentence exists instead of waiting for the whole answer.

The language is handled automatically without a visible picker. On Android 14+
the assistant enables `RecognizerIntent.EXTRA_ENABLE_LANGUAGE_DETECTION` and
`EXTRA_ENABLE_LANGUAGE_SWITCH` (balanced) with Hindi and English as the allowed
languages. The service reports `SpeechRecognizer.DETECTED_LANGUAGE` through
`RecognitionListener.onLanguageDetection`; the manager keeps that tag and attaches
it to the final result. Below Android 14 the app uses Hindi when the device language
is Hindi and English otherwise. Either way the language of the last final result is
sent to the backend as `language`, and the TTS engine is switched to that language
before the reply is spoken.

React Native 0.82 and newer are New Architecture only. The native modules are
therefore real TurboModules:

- Each package's `package.json` contains its own `codegenConfig`.
- Each package's `src/Native*.ts` declares the contract.
- The React Native Gradle Plugin generates the Java spec classes during each
  library build.
- The Kotlin modules extend the generated spec classes, so a TypeScript/Kotlin
  mismatch becomes a compile-time error instead of a runtime crash.

Native events are sent with `ReactContext.emitDeviceEvent()` and received with
`DeviceEventEmitter`. This is a public React Native API that works in bridgeless
mode. Event names are defined once in the two facade files.

Playback/recognition coordination lives in the host app so the two packages stay
independent. `useVoiceAssistant` passes `stopTts` as the `beforeCapture` option
to `useSpeechToText`. The hook keeps it in a ref, calls it after microphone
permission is granted and before `startListening` for normal and wake sessions,
and ignores callback errors so playback coordination can never block capture.
It does not call `beforeCapture` for the `bargeIn` monitor.

The STT package keeps its own `AudioSessionCoordinator` for microphone-owner
tracking:

- the STT package records who owns the microphone (`SPEECH_RECOGNIZER` or
  `WAKE_WORD`);
- the in-app wake listener runs through `SpeechRecognizerManager`, so it holds
  `SPEECH_RECOGNIZER`; `WAKE_WORD` is reserved for a future separate always-on
  detector and the screen and recogniser manager do not need to change for it;
- the TTS package has no coordinator and no reference to the STT package.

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

- `getEngines()` lists installed engines. The TTS package's manifest supplies
  the `<queries>` entry for `android.intent.action.TTS_SERVICE`, required on
  Android 11+. The picker adds one separate "System default engine" row; it
  describes choosing Android's default instead of repeating an engine's package
  name.
- `getLanguages()` uses `getAvailableLanguages()`, falling back to the locales in
  `getVoices()` when an engine does not populate the language set.
- `getVoices(tag)` reports name, locale, quality, latency, network requirement and
  whether the voice is listed but not installed
  (`KEY_FEATURE_NOT_INSTALLED`).
- `setLanguage()` returns `available`, `missing_data` or `not_supported`, which the
  UI explains instead of silently failing.
- `setVoice()` and `previewVoice()` select a voice and play a language-appropriate
  sample, then restore the previous voice. The Assistant screen remembers the
  voice picked for each language while the app is running, so switching between
  an English and a Hindi reply re-applies the matching choice. Reset on the Text
  to Speech screen forgets those choices.

Voice gender is not exposed by Android, so it is not displayed or invented.

## Permissions

`android/app/src/main/AndroidManifest.xml` declares:

- `android.permission.RECORD_AUDIO` — also contributed by the STT package
  manifest, and requested at runtime before the first recognition session.
- `android.permission.INTERNET` — needed by online recognition and the dev bundle.

Package manifests provide the package-visibility queries:

- the STT package declares `android.speech.RecognitionService` so the app can see
  recognition services;
- the TTS package declares `android.intent.action.TTS_SERVICE` so
  `TextToSpeech.getEngines()` can see engines.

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

### Assistant

- Uses Android 14+ language detection for Hindi/English and falls back to the
  device language on older Android versions. The screen has no language row and
  does not show the detected language as text.
- Lists the installed Android TTS voices for the current reply language. The
  voice can be selected and previewed with a short sample; the choice is kept per
  language while the app is running. Voice quality, network and install badges
  come from the engine, and no gender is guessed.
- Has a `Wake word: Siri` switch, on by default. While enabled, focused and in
  the foreground it listens for `Siri` and shows `Say Siri`. Saying `Siri`
  triggers the spoken cue `Hey`, then the question (or trailing words after
  `Siri`). Turning the switch off keeps manual mic use and shows
  `Off — tap Mic to ask.`
- Starts `SpeechRecognizer` in continuous mode and keeps it open across
  utterances.
- Shows partial text while speaking and appends finals to the transcript.
- Waits for 2 seconds without new speech, then sends the accumulated text to
  `POST /chat/stream` and shows the reply as it arrives.
- Speaks the reply sentence by sentence through the device TTS engine, queuing
  each sentence so the next one does not cut off the one being read. A Hindi
  danda (`।`) counts as the end of a sentence.
- With wake mode on, returns to waiting for `Siri` after the reply finishes.
  With wake mode off, resumes listening after the reply as before so a
  conversation can continue without tapping again.
- Stops the reply and starts listening when you talk over it. The mic monitors
  playback after 700 ms and ignores text that repeats the reply, so the app does
  not interrupt itself. While speaking, the mic button is labelled `Interrupt`;
  tapping it does the same thing when the recogniser cannot hear over the voice.
- Shows `Ready`, `Say Siri`, `Listening`, `Thinking`, `Speaking` or `Error`
  at the top.
- Stop ends the current turn or hands-free loop: it cancels a pending request,
  stops playback, or finalises and sends what was heard. While idle and only
  waiting for the wake word, Stop is disabled because there is no active turn.
- Leaving the Assistant tab or backgrounding the app releases the microphone;
  returning resumes wake listening if the switch is on.
- Tapping the mic while listening also stops the loop and sends.
- Copy copies the transcript and the reply; Clear resets both.
- Shows an RMS volume bar while listening and TTS progress while speaking.
- Explains missing service, missing permission, recogniser errors and backend
  failures.

The wake switch and the voice picker are the settings on this screen.
On-device recognition and partial results keep their defaults; the module still
accepts those flags if a later screen exposes them.

### Text to Speech

- Lists engines, languages and voices reported by the installed engine. The
  system-default option is separate from the installed engine entries and does
  not repeat the engine package name.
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
2. **Language detection needs Android 14.** On Android 14+ the app detects Hindi
   and English automatically. Below Android 14 it uses the device language (Hindi
   if the device is set to Hindi, otherwise English) and sends that tag. A
   recogniser that ignores the detection extras falls back to the tag it was
   given.
3. **On-device language models are engine-managed.** The native module can request
   a model download on API 33+, but the current screen does not expose that action.
4. **Continuous listening is emulated.** `SpeechRecognizer` has no continuous mode,
   so the manager restarts after each utterance. The assistant runs in that mode and
   adds its own 2-second silence timer on top.
5. **TTS pause/resume does not exist.** `TextToSpeech` can stop, but it cannot pause
   and resume an utterance. The UI offers Stop only.
6. **Voice gender is not exposed.** The voice list shows name, locale, quality,
   latency, network requirement and installed state; no gender is invented.
7. **"Supported" and "installed" are different.** An engine can support a locale
   while its voice data is missing; the UI says so and points to Android's TTS
   settings.
8. **Word-level progress is optional.** Some engines never call `onRangeStart`, so
   the progress bar can stay at zero during playback.
9. **No audio is saved.** There is no recording file, database or conversation
   history. The backend logs failed requests but stores nothing.
10. **A device without a recognition service cannot use speech-to-text.** This is
    common on bare AOSP emulator images.
11. **The silence delay is fixed at 2 seconds.** It is not configurable yet, and a
    long pause in the middle of a sentence sends the first half. A recognition error
    ends the hands-free loop rather than restarting it automatically.
12. **The reply voice depends on the installed TTS data.** The app switches the
    engine to the spoken language, but if that voice is not installed the reply is
    read with the previous voice. The error is not fatal; the loop continues.
13. **The model chooses the reply language.** The prompt asks it to match the user
    and the detected tag is a hint, so a mixed Hindi/English sentence can come back
    mixed. That is intended for Hinglish, but it is not a translation service.
14. **Interruption detection is a heuristic.** The recogniser hears the reply through
    the speaker to some degree, and echo cancellation varies by phone. A sentence
    that repeats two or more words from the reply, or a single unfamiliar word, is
    treated as the app's own voice and does not interrupt. A bare stop command is
    recognised in English and Hindi. If an echo still gets through, lower the media
    volume or use headphones; the Interrupt button always works.
15. **The wake word works only inside the app.** It listens only while the
    Assistant tab is focused, the app is in the foreground and the wake switch is
    on. Leaving the tab or backgrounding the app releases the microphone. There is
    no always-on background service. The matching is an exact Latin `siri`
    token (optionally after a short greeting), not a phonetic or Hindi detector,
    and the recogniser itself restarts about every 5–6 seconds when nobody is
    speaking.
16. **Voice choices last for the app session.** The Assistant remembers a
    selected voice per reply language in memory, not in persistent storage, so a
    restart returns to the engine defaults. Reset on the Text to Speech screen also
    clears the remembered choices.

## Wake-word design and remaining always-on gap

The in-app wake word uses the same `SpeechRecognizer` and `TextToSpeech` wrappers
as the rest of the app:

- `useVoiceAssistant` starts the wake listener only when the Assistant tab is
  focused, the app is in the foreground, the switch is on, and no turn is active.
  Navigation focus comes from `useIsFocused()` and foreground state comes from
  `AppState`.
- `src/utils/wakeWord.ts` is a pure JavaScript matcher with unit tests. It checks
  the start of the recognised utterance for the whole word `siri`, allows a
  short greeting such as `hey`, and returns the trailing words as the question.
  Keeping this parser separate makes punctuation, case and one-utterance handling
  testable without hardware.
- Wake events are routed through `useSpeechToText`'s dedicated `onWake` callback,
  so ignored wake results do not change the transcript or listening status.
- The native `keepAlive` flag makes recoverable `NO_MATCH` / timeout /
  `SERVER_DISCONNECTED` errors restart quietly without the normal failure cap or
  end-of-speech event. `cancelWake()` cancels the session without emitting a
  cancellation event, which prevents races with the next turn.
- On detection the app cancels wake listening, speaks `Hey`, waits for the TTS
  speaking state to finish, and then either sends the trailing question or starts
  one normal listening turn. Replies return to wake waiting when wake mode is on.
- Manual controls still bypass the wake word: tapping `Mic` cancels the wake
  session and starts a normal question, `Stop` stops the current turn, and the
  switch turns wake listening off without removing manual use.

A future always-on detector outside the app would claim
`AudioSessionCoordinator.MicOwner.WAKE_WORD` through
`AudioSessionCoordinator.beforeMicrophoneCapture(...)` and release it before
`SpeechRecognizerManager` starts. Because the STT package coordinator exposes
`currentOwner()`, the detector and recogniser cannot hold the microphone by
accident inside the package. The host app would still need to stop TTS before
that capture through its own `beforeCapture` callback. That would also need a
foreground service, a persistent notification, battery-usage handling and
`RECORD_AUDIO` while in the background; none of that is included here.

## Troubleshooting

**"No speech recognition service is installed or enabled"**

Check that the device has the Google app / Google Speech Services. On an emulator,
use a system image with Google Play services and sign in. Verify:

```bash
adb shell pm list packages | grep -i speech
```

**Recognition uses the wrong language**

On Android 14+ the app starts from the device language and lets the recogniser
switch between Hindi and English. Some services ignore the detection extras and
keep the starting tag, so a Hindi sentence can be transcribed as English. Below
Android 14 the app uses the device language directly (Hindi if the device is set
to Hindi, otherwise English), and there is no in-app language picker.

**The reply is in the wrong language**

The backend asks Gemini to match the user's language and sends the detected tag as
a hint. Check the backend log to see the request; a very short or mixed sentence can
be classified differently by the model and the recogniser.

**The language list is empty**

On Android 13+, the service may refuse `checkRecognitionSupport()`. The screen does
not display the list; detection then runs without the supported-language filter.

**No TTS engines appear**

Install or enable a TTS engine (Settings → System → Languages & input → Text-to-speech
output). The `<queries>` entry is already present; the engine itself must be installed.

**Metro cannot connect / cleartext HTTP blocked**

Debug builds set `android:usesCleartextTraffic="true"` in
`android/app/src/debug/AndroidManifest.xml`. Release builds do not.

**"Cannot reach the assistant"**

The backend is not running, the URL is wrong, or the phone cannot see the computer.
Check `curl http://localhost:8080/healthz` on the computer. For a physical device
over USB, run `adb reverse tcp:8080 tcp:8080` and keep
`http://127.0.0.1:8080` in `src/config.ts`. For an emulator use
`http://10.0.2.2:8080`; over Wi-Fi use the computer's LAN address, with both on
the same network. Release builds block plain HTTP.

**"The assistant is taking too long to answer"**

The stream stayed silent for 30 seconds. The usual cause is that the phone cannot
reach the backend, not that the model is slow. Check the address in
`src/config.ts` and, over USB, run `adb reverse tcp:8080 tcp:8080`. If the
backend is reachable, check its log; a working model normally starts answering in
about a second.

**Stuck on "Thinking"**

`streamChat` gives up when the stream has sent nothing for 30 seconds and shows
an error instead. If it always runs out, check the backend log: a slow or
overloaded model is the usual cause. The backend answers `503 high demand` from
Gemini as an error message.

**The reply is spoken one sentence at a time**

That is intended. The backend streams Gemini's answer, the first finished
sentence is queued to TTS immediately, and the rest are added behind it. If the
whole reply is read out only after it has all appeared, the model probably
answered in one long sentence; check the backend log and the answer text.

**The reply appears but nothing is spoken**

The TTS engine may be missing its voice data, or the reply language is not supported
by the selected voice. Open the Text to Speech tab and check that the engine speaks.
Also check that the media volume is up.

**A Hindi reply is read by an English voice**

The engine has no Hindi voice installed, so the language switch failed and the
previous voice was kept. Install the Hindi voice data in Android's text-to-speech
settings (Google Text-to-Speech → Install voice data → हिन्दी). If Hindi is
available, pick a Hindi voice on the Assistant screen; it is remembered for the
next Hindi reply.

**It sends before I finish talking**

Any pause of 2 seconds ends the turn, by design. Speak without long pauses, or
change `SILENCE_MS` in `src/hooks/useVoiceAssistant.ts` and reload the bundle.

**It never sends**

The timer starts from a partial result, speech start or end of speech. If the
recognition service sends none of these, nothing arms it. Watch the status; if it
shows `Error`, the loop has already stopped and the mic must be tapped again.

**"The connection to the recognition service was lost"**

The speech service can unbind between turns, especially when the system freezes
the Google app in the background. The manager ignores that error after it has
already cancelled a session, and retries it while hands-free is on. If the message
still appears, the service is genuinely unavailable; check the Google app / Speech
Services, then look at `adb logcat -s SpeechRecognizerManager:V` for the error code
and state.

**It stops talking by itself**

The interruption monitor can mistake the reply for the user if the recogniser
hears it badly. The echo filter ignores text that repeats the reply, but a noisy
or very loud speaker can produce two new-looking words. Lower the media volume,
use headphones, or tap `Stop` before the reply starts. If it happens with the
volume low, the recogniser is probably not cancelling the speaker echo on this
phone; report the log line instead of guessing.

**Talking over the reply does nothing**

The monitor starts 700 ms after playback begins and needs either a short stop
command ("stop", "wait", "no", "रुको") or two different words that are not in the
reply. A single "why?" is ignored on purpose, because one misheard word from the
reply looks the same. The mic button is labelled `Interrupt` while speaking and
always works. If every interruption is missed, check
`adb logcat -s SpeechRecognizerManager:V` for `AUDIO`, `CLIENT` or
`RECOGNIZER_BUSY`; some recognition services refuse to capture while text to
speech is playing.

**The app goes quiet as soon as it starts speaking**

Some engines stop their own playback when another component opens the microphone.
`useSpeechToText` skips `beforeCapture` for the barge-in monitor, so the app does
not stop TTS itself, but the engine can still do it. Use the `Interrupt` button
instead, or set the media volume to a level where the recogniser can hear both.
This is a device/engine limitation, not a JavaScript error.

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
- `react-native-native-speech-to-text` 0.1.0 (local workspace)
- `react-native-native-text-to-speech` 0.1.0 (local workspace)

The two speech packages live under `packages/` and are linked by npm workspaces;
they are not published to the npm registry yet.

Nothing else is needed for speech, TTS, sliders, icons or clipboard. Sliders use
`PanResponder`; icons are text glyphs; clipboard uses React Native's built-in
`Clipboard` behind one small wrapper so it can be replaced in one file if a future
React Native removes it.

## Notes for maintainers

- Change a native contract in its package's `src/Native*.ts` first. Gradle
  regenerates the spec and the Kotlin module stops compiling if it does not match.
- Event names live in each package's `src/SpeechToText.ts` or
  `src/TextToSpeech.ts`. Keep the Kotlin constants in sync.
- `SpeechRecognizer` must be created, started, stopped and destroyed on the main
  thread. The manager posts every public operation to the main looper.
- Only one recognition session may exist at a time. The STT package's
  `AudioSessionCoordinator` and the manager's own restart logic enforce that. The
  host app stops TTS before capture through `beforeCapture`.
- Long TTS text is chunked in the app hook (`splitForSpeech`) and queued with
  `append = true`. The TTS package does not split text; callers must keep each
  utterance below `TextToSpeech.getMaxSpeechInputLength()`.
