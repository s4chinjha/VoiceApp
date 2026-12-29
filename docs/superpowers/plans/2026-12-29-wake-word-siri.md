# In-app wake word "Siri"

## Goal

While the Assistant screen is open and the wake-word switch is on, listen for the
exact word **"Siri"**. When heard:

1. Stop wake listening.
2. Speak the short cue **"Hey"** with the existing device TTS.
3. Wait for the cue to finish.
4. If the same utterance had words after "Siri", send those words as the
   question. Otherwise listen for the question with the existing recogniser.
5. After the reply finishes, return to waiting for **"Siri"**.

The **Mic** button still starts a question without the wake word, and the
**Stop** button still stops the current reply/question. The switch turns wake
listening off without removing manual mic use. Leaving the Assistant tab or
sending the app to the background releases the microphone.

No new libraries, no cloud wake-word service, no always-on background service.
This uses the same Android `SpeechRecognizer` and `TextToSpeech` wrappers.

## Design decisions

- **Detection is done in JavaScript** from recogniser final results, using a pure
  helper `src/utils/wakeWord.ts`. It matches the whole Latin word `siri`
  case-insensitively, ignoring surrounding punctuation, and returns any text
  after it as the question.
- **Wake listening uses the existing recogniser in a filtered session.** Like the
  interruption monitor, its events go to a separate callback and do not update
  the transcript or the listening status.
- **Wake listening can wait indefinitely.** Add a native `keepAlive` option to
  the Android manager so recoverable `NO_MATCH`/timeout errors restart quietly
  without counting toward the normal failure cap or emitting "No speech"
  errors. Add a quiet `cancelWake()` method so detection cancels a pending
  restart without a cancellation event.
- **Wake mode is separate from hands-free mode.** `handsFree` still means an
  active question/reply turn. The wake session only exists while focused, wake
  is enabled, and no turn is active. After a reply ends, wake mode returns to
  wake listening instead of re-opening question listening.
- **The cue uses the existing TTS queue** (`speak("Hey")`) and a small state
  machine waits for speaking to start and then finish. It does not arm the
  barge-in monitor.
- **UI:** a `Wake word: Siri` switch on the Assistant screen, on by default,
  plus a waiting phase/status and a short helper line. The Assistant screen
  passes navigation focus into the hook; the hook also tracks app foreground
  state with `AppState`.

## Files and changes

1. `src/utils/wakeWord.ts` (new)
   - `detectWakeWord(text): {detected: boolean; question: string}`.
   - `WAKE_WORD = 'Siri'`.
2. `__tests__/wakeWord.test.ts` (new)
   - Tests exact detection, case/punctuation, trailing question extraction,
     prefix "Hey Siri", no substring match, rejection of the previous wake
     word, empty/other text and Hindi text.
3. `src/native/NativeSpeechToText.ts`, `SpeechToText.ts`
   - Add `keepAlive: boolean` to `StartListeningOptions`.
   - Add `cancelWake(): void`.
4. `android/.../SpeechRecognizerManager.kt`, `SpeechToTextModule.kt`
   - Read `keepAlive`; skip failure counting and end-of-speech error events for
     recoverable errors while `keepAlive` is true; still restart.
   - Add quiet `cancelWake()` sharing the quiet-cancel path with
     `cancelBargeIn()`.
5. `src/hooks/useSpeechToText.ts`
   - Add `onWake` option, `wakeRef`/`wakeActiveRef` filtering, `startWake()` and
     quiet `stopWake()`.
   - Expose `noteUtterance` to record a trailing wake question in the transcript.
   - Ensure normal `start()`/`startMonitor()`/`clear()`/unmount cleanly drop wake
     state; report start result so retries can be scheduled.
6. `src/hooks/useVoiceAssistant.ts`
   - Accept `{focused?: boolean}` and track `AppState`.
   - Wake enabled state/ref and switch setter.
   - Wake-start effect with quiet retry on transient errors.
   - `handleWake`: detect, stop wake, speak "Hey", wait, then either run the
     trailing question or start one question listening turn.
   - Post-reply effect: if wake is enabled and active, return to wake instead of
     restarting normal listening.
   - Stop/Mic/clear paths cancel any pending cue correctly; mic tap cancels wake
     and starts manual turn.
   - Expose `wakeEnabled`, `setWakeEnabled`, `wakeListening`, and `waiting` phase.
7. `src/types/assistant.ts`, `src/screens/SpeechToTextScreen.tsx`
   - Add `waiting` phase label/status and the wake switch row.
   - Pass `useIsFocused()` to `useVoiceAssistant`.
8. `README.md`
   - Update tests/verification, architecture, behavior, limitations, project
     layout, and replace stale "future wake-word" section with the implemented
     in-app wake word and remaining always-on limitations.
9. Verification
   - `npx tsc --noEmit`, `npx jest`, `npm run lint`, `./gradlew
     :app:compileDebugKotlin`, rebuild/install APK, device test speaking
     "Siri", "Siri <question>", interruption, tab/background release, and
     switching the wake switch off. Report only observed results.
