import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChatError, streamChat} from '../api/chat';
import type {AssistantPhase} from '../types/assistant';
import type {SpeechStatus} from '../types/speech';
import {
  languageLabel,
  recognitionOptions,
  resolveLanguageMode,
  supportsLanguageDetection,
  visibleLanguageOptions,
  voiceLanguageTag,
  type LanguageMode,
  type RecognitionOptions,
} from '../utils/language';
import {decideSilenceAction} from '../utils/silence';
import {bargeInDecision, isStopCommand} from '../utils/bargeIn';
import {appendUtterance, createSentenceStream} from '../utils/text';
import {useSpeechToText, type SpeechActivity} from './useSpeechToText';
import {useTextToSpeech} from './useTextToSpeech';

/**
 * Hands-free turn loop: the recogniser stays open, text accumulates until the
 * user has been silent for SILENCE_MS, then one request is sent. The reply is
 * streamed, shown as it arrives, and spoken sentence by sentence. Listening
 * resumes after playback so the conversation can continue without touching
 * the phone.
 */
const SILENCE_MS = 2000;
// Give playback a moment to settle before opening the interruption monitor.
// Starting at the same instant as the first word saves little and makes the
// recogniser more likely to report the engine's own audio.
const BARGE_IN_DELAY_MS = 700;

function describeChatError(error: unknown): string {
  if (error instanceof ChatError) {
    return error.message;
  }
  return 'The assistant could not answer. Please try again.';
}

export function useVoiceAssistant() {
  const tts = useTextToSpeech();
  const {
    beginReply,
    appendReply,
    endReply,
    prepareLanguage: prepareVoiceLanguage,
    stop: stopTts,
    speaking: ttsSpeaking,
    error: ttsError,
    progress: ttsProgress,
  } = tts;

  const [reply, setReply] = useState('');
  const [assistantError, setAssistantError] = useState<string | null>(null);
  const [thinking, setThinking] = useState(false);
  const [handsFree, setHandsFree] = useState(false);
  const [awaitingSpeech, setAwaitingSpeech] = useState(false);
  const [requestedMode, setRequestedMode] = useState<LanguageMode | null>(null);
  const [detectedLanguageTag, setDetectedLanguageTag] = useState('');

  // Only one request may be in flight. A new turn, Stop, or a screen unmount
  // aborts the previous one so a late answer cannot speak over the next turn.
  const abortRef = useRef<AbortController | null>(null);

  // Recognised text that has not been sent yet, plus the live partial result.
  const pendingRef = useRef('');
  const partialRef = useRef('');
  const statusRef = useRef<SpeechStatus>('idle');
  const awaitingFinalRef = useRef(false);
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handsFreeRef = useRef(false);

  // Language of the turn being collected, taken from the recogniser's final
  // result. Empty until a final arrives.
  const turnLanguageRef = useRef('');
  // Language the TTS engine is already set to, so a turn does not switch it
  // again for every reply.
  const voiceLanguageRef = useRef('');
  // Reply text as it arrives, read by the echo filter while speaking.
  const replyRef = useRef('');
  // A bare "stop" was heard. Its final result is the same command, not a new
  // question, so drop it instead of sending it to the backend.
  const discardStopFinalRef = useRef(false);
  // Mirrors of the speaking state for timers that are already running.
  const ttsSpeakingRef = useRef(false);
  // True from the first sentence of an assistant reply until playback ends.
  // Keeps a preview from the other tab from arming the interruption monitor.
  const assistantSpeakingRef = useRef(false);

  /**
   * Stable dispatcher. `useSpeechToText` registers its native listeners once,
   * so it must not receive a new `onActivity` callback on every render.
   */
  const activityRef = useRef<(activity: SpeechActivity) => void>(() => {});
  const onActivity = useCallback((activity: SpeechActivity) => {
    activityRef.current(activity);
  }, []);
  const bargeInRef = useRef<(activity: SpeechActivity) => void>(() => {});
  const onBargeIn = useCallback((activity: SpeechActivity) => {
    bargeInRef.current(activity);
  }, []);

  const speech = useSpeechToText({onActivity, onBargeIn});
  const {
    start: startSpeech,
    startMonitor: startBargeInMonitor,
    adopt: adoptBargeIn,
    adoptFinal: adoptBargeInFinal,
    stopMonitor: stopBargeInMonitor,
    stop: stopSpeech,
    cancel: cancelSpeech,
    clear: clearSpeech,
    isActive: speechActive,
    status: speechStatus,
    error: speechError,
  } = speech;

  useEffect(() => {
    ttsSpeakingRef.current = ttsSpeaking;
  }, [ttsSpeaking]);

  useEffect(() => {
    statusRef.current = speechStatus;
  }, [speechStatus]);

  // ---------------------------------------------------------------- language

  const detectionSupported = supportsLanguageDetection(speech.capabilities?.apiLevel);
  // Before the capabilities arrive, assume detection exists so the picker does
  // not flash from English to Auto on Android 14+.
  const showAuto = speech.capabilities === null || detectionSupported;
  const languageMode: LanguageMode = resolveLanguageMode(
    requestedMode,
    speech.effectiveLanguage,
    detectionSupported,
    speech.capabilities !== null,
  );

  const languageOptions = useMemo(
    () =>
      recognitionOptions(
        languageMode,
        speech.effectiveLanguage,
        speech.serviceLocales.map(locale => locale.tag),
        speech.capabilities?.apiLevel,
      ),
    [
      languageMode,
      speech.capabilities?.apiLevel,
      speech.effectiveLanguage,
      speech.serviceLocales,
    ],
  );

  // Read inside callbacks so a language change does not rebuild every handler.
  const languageOptionsRef = useRef<RecognitionOptions>(languageOptions);
  useEffect(() => {
    languageOptionsRef.current = languageOptions;
  }, [languageOptions]);

  const visibleLanguages = useMemo(
    () => visibleLanguageOptions(showAuto),
    [showAuto],
  );

  const cancelPending = useCallback(() => {
    const controller = abortRef.current;
    abortRef.current = null;
    controller?.abort();
  }, []);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  /**
   * Points the TTS engine at the language of this turn. A failure is not fatal:
   * the reply is still read, in the previous voice.
   */
  const ensureVoiceLanguage = useCallback(
    async (tag: string) => {
      const target = voiceLanguageTag(tag);
      if (!target || target === voiceLanguageRef.current) {
        return;
      }
      const applied = await prepareVoiceLanguage(target);
      if (applied) {
        voiceLanguageRef.current = target;
      }
    },
    [prepareVoiceLanguage],
  );

  const runTurn = useCallback(
    async (text: string, language: string) => {
      cancelPending();
      const controller = new AbortController();
      abortRef.current = controller;

      setThinking(true);
      setAssistantError(null);
      setReply('');
      replyRef.current = '';

      // Switch the voice while the request is in flight instead of afterwards.
      const voiceReady = ensureVoiceLanguage(language);
      const sentences = createSentenceStream();
      let answer = '';
      let speechStarted = false;

      // Queue sentences in order. The native speak call resolves when the text
      // is queued, not when it is read aloud, so later sentences keep arriving
      // while the first is already playing.
      let queue = Promise.resolve();
      const enqueue = (sentence: string) => {
        queue = queue.then(async () => {
          if (controller.signal.aborted) {
            return;
          }
          if (!speechStarted) {
            speechStarted = true;
            await voiceReady;
            if (controller.signal.aborted) {
              return;
            }
            beginReply();
            assistantSpeakingRef.current = true;
            setThinking(false);
          }
          await appendReply(sentence);
        });
      };

      try {
        await streamChat(text, {
          signal: controller.signal,
          language: language || undefined,
          onDelta(delta) {
            answer += delta;
            replyRef.current = answer;
            setReply(answer);
            sentences.push(delta).forEach(enqueue);
          },
        });
        if (controller.signal.aborted) {
          return;
        }

        const tail = sentences.flush();
        tail.forEach(enqueue);
        await queue;
        if (controller.signal.aborted) {
          return;
        }

        const finished = answer.trim();
        if (!finished) {
          throw new ChatError('bad-response', 'The assistant sent an empty reply.');
        }

        setReply(finished);
        replyRef.current = finished;
        setAwaitingSpeech(true);
      } catch (caught) {
        setThinking(false);
        if (controller.signal.aborted) {
          return;
        }
        if (caught instanceof ChatError && caught.code === 'cancelled') {
          return;
        }
        handsFreeRef.current = false;
        setHandsFree(false);
        setAssistantError(describeChatError(caught));
      } finally {
        if (speechStarted) {
          endReply();
        }
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [appendReply, beginReply, cancelPending, endReply, ensureVoiceLanguage],
  );

  const flushPending = useCallback(async () => {
    clearSilenceTimer();
    awaitingFinalRef.current = false;

    const text = pendingRef.current.trim();
    const language =
      turnLanguageRef.current || languageOptionsRef.current.languageTag;
    pendingRef.current = '';
    partialRef.current = '';
    turnLanguageRef.current = '';

    if (!text) {
      return;
    }

    // Free the microphone before the reply is spoken, otherwise the recogniser
    // would capture the app's own voice.
    cancelSpeech();
    await runTurn(text, language);
  }, [cancelSpeech, clearSilenceTimer, runTurn]);

  /**
   * The 2-second timer fired. Ask the recogniser for the final result of any
   * utterance that is still open, and send the accumulated text otherwise.
   */
  const handleSilence = useCallback(() => {
    silenceTimerRef.current = null;
    if (!handsFreeRef.current || awaitingFinalRef.current) {
      return;
    }

    const action = decideSilenceAction(statusRef.current, partialRef.current);
    if (action === 'send') {
      flushPending();
      return;
    }

    // `wait` and `finalise` both end in a final result, which sends.
    awaitingFinalRef.current = true;
    if (action === 'finalise') {
      stopSpeech();
    }
  }, [flushPending, stopSpeech]);

  const resetSilenceTimer = useCallback(() => {
    if (!handsFreeRef.current) {
      return;
    }
    clearSilenceTimer();
    silenceTimerRef.current = setTimeout(handleSilence, SILENCE_MS);
  }, [clearSilenceTimer, handleSilence]);

  const handleActivity = useCallback(
    (activity: SpeechActivity) => {
      switch (activity.type) {
        case 'speechDetected':
          discardStopFinalRef.current = false;
          partialRef.current = '';
          resetSilenceTimer();
          break;

        case 'partial':
          partialRef.current = activity.text;
          if (activity.text.trim()) {
            resetSilenceTimer();
          }
          break;

        case 'endOfSpeech':
          // Silence starts here; do not restart the timer on the final result
          // as well, or the user would wait twice as long.
          resetSilenceTimer();
          break;

        case 'final': {
          // A bare stop command interrupted the reply; its final is the same
          // command, so it must not become the next question.
          if (discardStopFinalRef.current) {
            discardStopFinalRef.current = false;
            const finalText = activity.text.trim() || partialRef.current.trim();
            if (!finalText || isStopCommand(finalText)) {
              partialRef.current = '';
              clearSilenceTimer();
              break;
            }
          }

          // Some engines return an empty final after a stop; keep the partial
          // rather than silently dropping the sentence.
          const text = activity.text.trim() || partialRef.current.trim();
          if (text) {
            pendingRef.current = appendUtterance(pendingRef.current, text);
          }
          if (activity.languageTag) {
            turnLanguageRef.current = activity.languageTag;
            setDetectedLanguageTag(activity.languageTag);
          }
          partialRef.current = '';

          if (awaitingFinalRef.current) {
            awaitingFinalRef.current = false;
            flushPending();
          } else if (handsFreeRef.current && !silenceTimerRef.current) {
            resetSilenceTimer();
          }
          break;
        }

        case 'cancelled':
          partialRef.current = '';
          awaitingFinalRef.current = false;
          clearSilenceTimer();
          break;

        case 'error':
          partialRef.current = '';
          awaitingFinalRef.current = false;
          clearSilenceTimer();
          handsFreeRef.current = false;
          setHandsFree(false);
          if (pendingRef.current.trim()) {
            // Send what was already recognised instead of losing it.
            flushPending();
          }
          break;

        case 'ready':
          break;
      }
    },
    [clearSilenceTimer, flushPending, resetSilenceTimer],
  );

  useEffect(() => {
    activityRef.current = handleActivity;
  }, [handleActivity]);

  /**
   * The interruption monitor heard something while the reply was playing.
   * Ignore the app's own voice, otherwise stop the old reply and turn the
   * same recogniser session into the next listening turn.
   */
  const handleBargeIn = useCallback(
    (activity: SpeechActivity) => {
      if (activity.type !== 'partial' && activity.type !== 'final') {
        return;
      }
      if (!handsFreeRef.current) {
        return;
      }
      const heard = activity.text.trim();
      if (!heard || bargeInDecision(heard, replyRef.current) !== 'interrupt') {
        return;
      }

      assistantSpeakingRef.current = false;
      setAwaitingSpeech(false);
      setThinking(false);
      setAssistantError(null);
      cancelPending();
      clearSilenceTimer();
      awaitingFinalRef.current = false;
      pendingRef.current = '';
      partialRef.current = '';
      turnLanguageRef.current = '';

      // Stop the old reply before the new words are processed. The stream is
      // aborted, so `endReply` in the old turn has nothing left to speak.
      stopTts();

      // A bare "stop" or "रुको" is not a question. Keep listening, but drop
      // its final result so the command is not sent to the model.
      const commandOnly = isStopCommand(heard);
      if (activity.type === 'partial') {
        discardStopFinalRef.current = commandOnly;
        adoptBargeIn(commandOnly ? '' : heard);
      } else if (commandOnly) {
        discardStopFinalRef.current = false;
        adoptBargeIn('');
      } else {
        discardStopFinalRef.current = false;
        adoptBargeInFinal(heard, activity.languageTag);
      }
    },
    [
      adoptBargeIn,
      adoptBargeInFinal,
      cancelPending,
      clearSilenceTimer,
      stopTts,
    ],
  );

  useEffect(() => {
    bargeInRef.current = handleBargeIn;
  }, [handleBargeIn]);

  /**
   * Arm the interruption monitor shortly after the reply starts playing. Only
   * the assistant's own reply in the hands-free loop is monitored; a preview
   * from the Text to Speech tab must not open the microphone.
   */
  useEffect(() => {
    if (!ttsSpeaking || !assistantSpeakingRef.current || !handsFreeRef.current) {
      return;
    }
    const timer = setTimeout(() => {
      if (
        !ttsSpeakingRef.current ||
        !assistantSpeakingRef.current ||
        !handsFreeRef.current
      ) {
        return;
      }
      startBargeInMonitor(languageOptionsRef.current);
    }, BARGE_IN_DELAY_MS);
    return () => clearTimeout(timer);
  }, [startBargeInMonitor, ttsSpeaking]);

  /**
   * Playback ended, failed, or was stopped. Do not leave the interruption
   * monitor holding the microphone; a normal session starts below when the
   * hands-free loop is still on.
   */
  useEffect(() => {
    if (ttsSpeaking) {
      return;
    }
    assistantSpeakingRef.current = false;
    stopBargeInMonitor();
  }, [stopBargeInMonitor, ttsSpeaking]);

  /**
   * `speak` resolves once the chunks are queued, not when the last word has
   * been spoken. Wait for the engine's speaking flag to drop, then listen
   * again if the hands-free loop is still on.
   */
  useEffect(() => {
    if (!awaitingSpeech) {
      return;
    }
    if (ttsSpeaking) {
      return;
    }

    setAwaitingSpeech(false);

    if (ttsError) {
      handsFreeRef.current = false;
      setHandsFree(false);
      return;
    }
    if (handsFreeRef.current) {
      startSpeech({continuous: true, ...languageOptionsRef.current});
    }
  }, [awaitingSpeech, startSpeech, ttsError, ttsSpeaking]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (silenceTimerRef.current) {
        clearTimeout(silenceTimerRef.current);
      }
    };
  }, []);

  const startListening = useCallback(async () => {
    cancelPending();
    setThinking(false);
    setAssistantError(null);
    setAwaitingSpeech(false);
    clearSilenceTimer();
    awaitingFinalRef.current = false;
    pendingRef.current = '';
    partialRef.current = '';
    turnLanguageRef.current = '';
    assistantSpeakingRef.current = false;
    discardStopFinalRef.current = false;
    stopBargeInMonitor();
    if (ttsSpeaking) {
      stopTts();
    }
    await startSpeech({continuous: true, ...languageOptionsRef.current});
  }, [
    cancelPending,
    clearSilenceTimer,
    startSpeech,
    stopBargeInMonitor,
    stopTts,
    ttsSpeaking,
  ]);

  const startHandsFree = useCallback(async () => {
    handsFreeRef.current = true;
    setHandsFree(true);
    await startListening();
  }, [startListening]);

  /**
   * Applies a language choice. While the loop is waiting for speech the current
   * session is restarted so the recogniser switches immediately; during a turn
   * the choice applies from the next turn.
   */
  const changeLanguageMode = useCallback(
    (mode: LanguageMode) => {
      if (mode === languageMode) {
        return;
      }
      setRequestedMode(mode);

      const next = recognitionOptions(
        mode,
        speech.effectiveLanguage,
        speech.serviceLocales.map(locale => locale.tag),
        speech.capabilities?.apiLevel,
      );
      languageOptionsRef.current = next;

      if (
        !handsFreeRef.current ||
        thinking ||
        ttsSpeaking ||
        awaitingSpeech
      ) {
        return;
      }

      cancelPending();
      clearSilenceTimer();
      awaitingFinalRef.current = false;
      pendingRef.current = '';
      partialRef.current = '';
      turnLanguageRef.current = '';
      cancelSpeech();
      startSpeech({continuous: true, ...next});
    },
    [
      awaitingSpeech,
      cancelPending,
      cancelSpeech,
      clearSilenceTimer,
      languageMode,
      speech.capabilities?.apiLevel,
      speech.effectiveLanguage,
      speech.serviceLocales,
      startSpeech,
      thinking,
      ttsSpeaking,
    ],
  );

  const stop = useCallback(() => {
    handsFreeRef.current = false;
    setHandsFree(false);
    setAwaitingSpeech(false);
    awaitingFinalRef.current = false;
    clearSilenceTimer();
    cancelPending();
    setThinking(false);
    assistantSpeakingRef.current = false;
    stopBargeInMonitor();

    if (ttsSpeaking) {
      stopTts();
      return;
    }

    if (speechActive || speechStatus === 'processing') {
      // Send what was heard, but do not start another listening session.
      awaitingFinalRef.current = true;
      stopSpeech();
      return;
    }

    flushPending();
  }, [
    cancelPending,
    clearSilenceTimer,
    flushPending,
    speechActive,
    speechStatus,
    stopBargeInMonitor,
    stopSpeech,
    stopTts,
    ttsSpeaking,
  ]);

  const toggleMic = useCallback(async () => {
    // While the reply is playing, the mic is an interruption button: stop the
    // reply and start listening for what the user wants instead.
    if (ttsSpeaking) {
      await startHandsFree();
      return;
    }

    const active = speechActive || speechStatus === 'processing';

    // `handsFreeRef` also covers the short gap between the recogniser's final
    // and its automatic restart, where no session is active yet. Without it, a
    // tap in that gap would discard untransmitted text and start over.
    if (active || handsFreeRef.current) {
      handsFreeRef.current = false;
      setHandsFree(false);
      clearSilenceTimer();

      if (active) {
        awaitingFinalRef.current = true;
        stopSpeech();
        return;
      }

      awaitingFinalRef.current = false;
      flushPending();
      return;
    }

    if (thinking) {
      return;
    }

    await startHandsFree();
  }, [
    clearSilenceTimer,
    flushPending,
    speechActive,
    speechStatus,
    startHandsFree,
    stopSpeech,
    thinking,
    ttsSpeaking,
  ]);

  const clearConversation = useCallback(() => {
    handsFreeRef.current = false;
    setHandsFree(false);
    setAwaitingSpeech(false);
    awaitingFinalRef.current = false;
    cancelPending();
    clearSilenceTimer();
    setThinking(false);
    setReply('');
    setAssistantError(null);
    setDetectedLanguageTag('');
    pendingRef.current = '';
    partialRef.current = '';
    turnLanguageRef.current = '';
    replyRef.current = '';
    assistantSpeakingRef.current = false;
    discardStopFinalRef.current = false;
    stopBargeInMonitor();
    if (ttsSpeaking) {
      stopTts();
    }
    clearSpeech();
  }, [
    cancelPending,
    clearSilenceTimer,
    clearSpeech,
    stopBargeInMonitor,
    stopTts,
    ttsSpeaking,
  ]);

  const error = speechError ?? assistantError ?? ttsError;

  const phase: AssistantPhase = ttsSpeaking
    ? 'speaking'
    : thinking
      ? 'thinking'
      : error
        ? 'error'
        : speechActive || speechStatus === 'processing' || handsFree
          ? 'listening'
          : 'idle';

  const languageNote = detectedLanguageTag
    ? `${languageLabel(detectedLanguageTag) || detectedLanguageTag} detected`
    : languageMode === 'auto'
      ? 'Detects Hindi and English'
      : '';

  return {
    speech,
    tts,
    phase,
    reply,
    error,
    thinking,
    handsFree,
    awaitingSpeech,
    startListening,
    toggleMic,
    stop,
    clearConversation,
    ttsProgress,
    languageMode,
    languageOptions: visibleLanguages,
    languageNote,
    detectionSupported,
    changeLanguageMode,
  };
}

export type UseVoiceAssistant = ReturnType<typeof useVoiceAssistant>;
