# Native Speech Packages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract the existing Android speech-recognition and text-to-speech TurboModules into two independent local React Native npm packages, wire the app to them, and verify the existing behavior still builds and tests cleanly.

**Architecture:** Add npm workspaces under `packages/`. Each package owns its TypeScript spec/facade and Android Kotlin module/manager, with its own `codegenConfig`, Gradle library module, manifest queries, and TurboModule package registration. The app autolinks both libraries and keeps wake-word, silence, barge-in, and playback/recognition arbitration in its hooks.

**Tech Stack:** React Native 0.88.1 (New Architecture), TypeScript 6.0.3, Kotlin 2.2.0, Android Gradle Plugin 9 with `com.facebook.react`, React Native Codegen, npm workspaces.

**Spec:** `README.md` and the existing native/TurboModule implementation in this worktree.

## Global Constraints

- Package names are exactly `react-native-native-speech-to-text` and `react-native-native-text-to-speech`; both start at version `0.1.0`.
- Keep native TurboModule names `NativeSpeechToText` and `NativeTextToSpeech`, all existing JS event names, error codes, method signatures, payload shapes, and Android error behavior unchanged.
- Both packages are independent: no package imports or depends on the other package or the Go backend.
- Android only for this extraction; no iOS implementation, no native rewrite beyond package moves and removing cross-package arbitration.
- The main app owns Siri wake-word filtering, silence timing, assistant turns, and stopping TTS before non-`bargeIn` microphone capture.
- Use local npm workspace dependencies only. Do not publish packages.
- Do not commit or push changes without explicit user approval.
- Preserve existing passing checks: TypeScript, Jest, lint (existing warnings allowed), Go tests, and Android Kotlin compilation.

## Review Focus

- A normal or wake microphone session must stop active TTS before capture, while a `bargeIn` interruption monitor must not stop playback.
- Each package's Codegen spec must generate the spec class its Kotlin module extends, with unique codegen names and Java packages.
- React Native autolinking must discover both package classes after removing manual app registration.
- Published package contents must exclude Android build output and tests while including `src`, `android`, and package docs.
- Package JS APIs must keep the same event names and delegate all native methods with the same arguments and defaults as before.

---

### Task 1: Workspace and speech-to-text JS package

**Files:**
- Create: `packages/react-native-native-speech-to-text/package.json`
- Create: `packages/react-native-native-speech-to-text/src/NativeSpeechToText.ts`
- Create: `packages/react-native-native-speech-to-text/src/SpeechToText.ts`
- Create: `packages/react-native-native-speech-to-text/src/index.ts`
- Create: `packages/react-native-native-speech-to-text/__tests__/SpeechToText.test.ts`
- Modify: `package.json` (workspaces and dependency on `react-native-native-speech-to-text`)
- Modify: `package-lock.json` via `npm install`
- Modify: `.gitignore` (package Android build output)

**Interfaces:**
- Produces: `SpeechToText`, `SpeechEvents`, `onSpeechEvent`, and exported STT types from `react-native-native-speech-to-text`.
- Produces: `codegenConfig` `NativeSpeechToTextSpecs` with `jsSrcsDir: "src"` and Java package `com.nativespeech.stt.specs`.

- [ ] **Step 1: Write the failing facade test**

Test that `SpeechEvents` keeps the eight existing event names, `onSpeechEvent` subscribes through `DeviceEventEmitter`, and each `SpeechToText` method delegates to the mocked TurboModule with the original arguments.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest packages/react-native-native-speech-to-text/__tests__/SpeechToText.test.ts --runInBand`

Expected: fail because the package source does not exist.

- [ ] **Step 3: Create the workspace/package metadata and move STT JS spec/facade**

Move the existing spec and facade into the package, export them from `src/index.ts`, configure `main`/`types`/`react-native` to `src/index.ts`, declare React Native peer dependencies, and add the package to root workspaces. Update `.gitignore` for package Android build directories.

- [ ] **Step 4: Run the test and install workspaces**

Run: `npm install`, then `npx jest packages/react-native-native-speech-to-text/__tests__/SpeechToText.test.ts --runInBand`

Expected: test passes.

### Task 2: Speech-to-text Android library

**Files:**
- Create: `packages/react-native-native-speech-to-text/android/build.gradle`
- Create: `packages/react-native-native-speech-to-text/android/src/main/AndroidManifest.xml`
- Create: `packages/react-native-native-speech-to-text/android/src/main/java/com/nativespeech/stt/SpeechRecognizerManager.kt`
- Create: `packages/react-native-native-speech-to-text/android/src/main/java/com/nativespeech/stt/SpeechToTextModule.kt`
- Create: `packages/react-native-native-speech-to-text/android/src/main/java/com/nativespeech/stt/SpeechPackage.kt`
- Create: `packages/react-native-native-speech-to-text/android/src/main/java/com/nativespeech/stt/AudioSessionCoordinator.kt`

**Interfaces:**
- Consumes: generated `com.nativespeech.stt.specs.NativeSpeechToTextSpec` from `NativeSpeechToText.ts`.
- Produces: autolinkable `com.nativespeech.stt.SpeechPackage` exposing module `NativeSpeechToText`.

- [ ] **Step 1: Copy/move the existing Kotlin manager, module, and package class with the new namespace and spec import**

Keep the existing recognition behavior and events unchanged. Move the microphone owner tracker into the package with its TTS registration removed, and remove the `keepTextToSpeech` parameter from its call site. Update `bargeIn` comments to describe playback coordination as the host app's responsibility.

- [ ] **Step 2: Add the library Gradle config, manifest, and Codegen package settings**

Use the React Native library plugin pattern (`com.android.library`, conditional Kotlin fallback, `com.facebook.react`), read SDK versions from the root project with defaults, and include the RecognitionService query and `RECORD_AUDIO` permission in the package manifest.

- [ ] **Step 3: Build the STT library module**

Run: `cd android && ./gradlew :react-native-native-speech-to-text:compileDebugKotlin`

Expected: Codegen generates `NativeSpeechToTextSpec.java`, Kotlin compiles, and the task succeeds.

### Task 3: Text-to-speech JS package

**Files:**
- Create: `packages/react-native-native-text-to-speech/package.json`
- Create: `packages/react-native-native-text-to-speech/src/NativeTextToSpeech.ts`
- Create: `packages/react-native-native-text-to-speech/src/TextToSpeech.ts`
- Create: `packages/react-native-native-text-to-speech/src/index.ts`
- Create: `packages/react-native-native-text-to-speech/__tests__/TextToSpeech.test.ts`
- Modify: `package.json` (dependency on `react-native-native-text-to-speech`)
- Modify: `package-lock.json` via `npm install`

**Interfaces:**
- Produces: `TextToSpeech`, `TtsEvents`, `onTtsEvent`, and exported TTS types from `react-native-native-text-to-speech`.
- Produces: `codegenConfig` `NativeTextToSpeechSpecs` with `jsSrcsDir: "src"` and Java package `com.nativespeech.tts.specs`.

- [ ] **Step 1: Write the failing facade test**

Test that all seven event names are unchanged, `onTtsEvent` subscribes through `DeviceEventEmitter`, and each `TextToSpeech` method delegates with the original defaults (`initialize()` engine `''`, `getVoices()` tag `''`, `speak(text)` append `false`).

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest packages/react-native-native-text-to-speech/__tests__/TextToSpeech.test.ts --runInBand`

Expected: fail because the package source does not exist.

- [ ] **Step 3: Create the package metadata and move TTS JS spec/facade**

Keep the exact spec/facade contract and export all types from `src/index.ts`. Add the workspace dependency and install.

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx jest packages/react-native-native-text-to-speech/__tests__/TextToSpeech.test.ts --runInBand`

Expected: test passes.

### Task 4: Text-to-speech Android library

**Files:**
- Create: `packages/react-native-native-text-to-speech/android/build.gradle`
- Create: `packages/react-native-native-text-to-speech/android/src/main/AndroidManifest.xml`
- Create: `packages/react-native-native-text-to-speech/android/src/main/java/com/nativespeech/tts/TextToSpeechManager.kt`
- Create: `packages/react-native-native-text-to-speech/android/src/main/java/com/nativespeech/tts/TextToSpeechModule.kt`
- Create: `packages/react-native-native-text-to-speech/android/src/main/java/com/nativespeech/tts/TtsPackage.kt`

**Interfaces:**
- Consumes: generated `com.nativespeech.tts.specs.NativeTextToSpeechSpec` from `NativeTextToSpeech.ts`.
- Produces: autolinkable `com.nativespeech.tts.TtsPackage` exposing module `NativeTextToSpeech`.

- [ ] **Step 1: Copy/move the existing TTS manager, module, and package class with the new namespace and spec import**

Remove only the `AudioSessionCoordinator` import, initialization registration, and release unregistration. Keep all engine, voice, queue, event, and preview behavior unchanged.

- [ ] **Step 2: Add the library Gradle config, manifest, and package metadata**

Use the same library Gradle pattern as STT and include the TTS_SERVICE query in the package manifest.

- [ ] **Step 3: Build the TTS library module**

Run: `cd android && ./gradlew :react-native-native-text-to-speech:compileDebugKotlin`

Expected: Codegen generates `NativeTextToSpeechSpec.java`, Kotlin compiles, and the task succeeds.

### Task 5: Wire the app to the packages and verify behavior

**Files:**
- Modify: `src/hooks/useSpeechToText.ts`
- Modify: `src/hooks/useTextToSpeech.ts`
- Modify: `src/hooks/useVoiceAssistant.ts`
- Modify: `src/components/VoiceSelector.tsx`
- Create: `__tests__/speechPackageCoordination.test.tsx`
- Modify: `android/app/src/main/java/com/voiceapp/MainApplication.kt`
- Delete: `src/native/NativeSpeechToText.ts`
- Delete: `src/native/SpeechToText.ts`
- Delete: `src/native/NativeTextToSpeech.ts`
- Delete: `src/native/TextToSpeech.ts`
- Delete: `android/app/src/main/java/com/voiceapp/speech/SpeechRecognizerManager.kt`
- Delete: `android/app/src/main/java/com/voiceapp/speech/SpeechToTextModule.kt`
- Delete: `android/app/src/main/java/com/voiceapp/tts/TextToSpeechManager.kt`
- Delete: `android/app/src/main/java/com/voiceapp/tts/TextToSpeechModule.kt`
- Delete: `android/app/src/main/java/com/voiceapp/audio/AudioSessionCoordinator.kt`
- Delete: `android/app/src/main/java/com/voiceapp/packages/SpeechPackage.kt`
- Delete: `android/app/src/main/java/com/voiceapp/packages/TtsPackage.kt`
- Modify: `package.json` (remove app `codegenConfig`)

**Interfaces:**
- Consumes: both package APIs through workspace imports.
- Produces: `useSpeechToText({beforeCapture})` that calls `beforeCapture` before permission-approved normal and wake capture, but never before `startMonitor` (`bargeIn`) capture.

- [ ] **Step 1: Write the failing coordination test**

Render `useSpeechToText` through a small test harness with mocked package APIs and `PermissionsAndroid`. Assert `beforeCapture` runs before `startListening` for a normal start, and does not run for `startMonitor`.

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx jest __tests__/speechPackageCoordination.test.tsx --runInBand`

Expected: fail because `beforeCapture` is not implemented.

- [ ] **Step 3: Implement app wiring**

Update hook/component imports to package names, add the `beforeCapture` ref/callback calls guarded so callback errors do not block capture, pass `stopTts` from `useVoiceAssistant`, remove app codegen and old native/JS native files, and let `PackageList` autolink both package classes.

- [ ] **Step 4: Verify app tests, types, and lint**

Run: `npx tsc --noEmit`, `npx jest --runInBand`, `npm run lint`

Expected: TypeScript passes, all Jest suites pass (including new tests), lint has 0 errors.

- [ ] **Step 5: Verify autolinking and Android build**

Run: `npx react-native config`, then `cd android && ./gradlew :app:compileDebugKotlin`

Expected: config lists both packages with `SpeechPackage`/`TtsPackage` imports, and app compilation succeeds with generated package list.

- [ ] **Step 6: Verify Metro resolution and Go backend**

Run a production JS bundle with `npx react-native bundle --platform android --dev false --entry-file index.js --bundle-output /tmp/voiceapp-package-test.bundle --assets-dest /tmp/voiceapp-package-assets`, and run `go test ./... -count=1` in `backend/`.

Expected: both commands succeed.

### Task 6: Package documentation and publication readiness

**Files:**
- Create: `packages/react-native-native-speech-to-text/README.md`
- Create: `packages/react-native-native-speech-to-text/LICENSE`
- Create: `packages/react-native-native-text-to-speech/README.md`
- Create: `packages/react-native-native-text-to-speech/LICENSE`
- Modify: `README.md`

**Interfaces:**
- Produces: package-level usage docs, install/autolinking notes, event/payload reference, Android-only/no-iOS note, and local workspace dependency instructions.

- [ ] **Step 1: Write package READMEs and license files**

Document installation, requirements, Codegen/autolinking, JS API, events, permissions/queries, and the app's responsibility to stop TTS before non-`bargeIn` STT capture. Set package metadata `files` to include only published assets.

- [ ] **Step 2: Update root README**

Describe the new workspace layout, app imports, app-level audio coordination, and update verification status without claiming physical-device testing that was not run.

- [ ] **Step 3: Verify package contents**

Run: `npm pack --dry-run --workspace react-native-native-speech-to-text` and `npm pack --dry-run --workspace react-native-native-text-to-speech`

Expected: tarballs include `src`, `android`, README, LICENSE, and package.json; no tests or Android build output.

- [ ] **Step 4: Final full verification**

Run all checks again: `npx tsc --noEmit`, `npx jest --runInBand`, `npm run lint`, `go test ./... -count=1` in `backend/`, and `./gradlew :app:compileDebugKotlin` in `android/`. Report passes, existing lint warnings, and hardware checks still required.
