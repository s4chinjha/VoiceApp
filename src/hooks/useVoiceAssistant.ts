import {useCallback, useEffect, useRef, useState} from 'react';
import {ChatError, postChat} from '../api/chat';
import type {AssistantPhase} from '../types/assistant';
import type {SpeechStatus} from '../types/speech';
import {decideSilenceAction} from '../utils/silence';
import {appendUtterance} from '../utils/text';
import {useSpeechToText, type SpeechActivity} from './useSpeechToText';
import {useTextToSpeech} from './useTextToSpeech';

/**
 * Hands-free turn loop: the recogniser stays open, text accumulates until the
 * user has been silent for SILENCE_MS, then one request is sent and the reply
 * is spoken. Listening resumes after playback so the conversation can continue
 * without touching the phone.
 */
const SILENCE_MS = 2000;

function describeChatError(error: unknown): string {
  if (error instanceof ChatError) {
    return error.message;
  }
  return 'The assistant could not answer. Please try again.';
}

export function useVoiceAssistant() {
  const tts = useTextToSpeech();
  const {
    speak: speakReply,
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

  /**
   * Stable dispatcher. `useSpeechToText` registers its native listeners once,
   * so it must not receive a new `onActivity` callback on every render.
   */
  const activityRef = useRef<(activity: SpeechActivity) => void>(() => {});
  const onActivity = useCallback((activity: SpeechActivity) => {
    activityRef.current(activity);
  }, []);

  const speech = useSpeechToText({onActivity});
  const {
    start: startSpeech,
    stop: stopSpeech,
    cancel: cancelSpeech,
    clear: clearSpeech,
    isActive: speechActive,
    status: speechStatus,
    error: speechError,
  } = speech;

  useEffect(() => {
    statusRef.current = speechStatus;
  }, [speechStatus]);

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

  const runTurn = useCallback(
    async (text: string) => {
      cancelPending();
      const controller = new AbortController();
      abortRef.current = controller;

      setThinking(true);
      setAssistantError(null);

      try {
        const answer = await postChat(text, {signal: controller.signal});
        if (controller.signal.aborted) {
          return;
        }

        // Show the answer as soon as it arrives; speaking starts right after.
        setReply(answer);
        setThinking(false);
        await speakReply(answer);
        if (!controller.signal.aborted) {
          setAwaitingSpeech(true);
        }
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
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [cancelPending, speakReply],
  );

  const flushPending = useCallback(async () => {
    clearSilenceTimer();
    awaitingFinalRef.current = false;

    const text = pendingRef.current.trim();
    pendingRef.current = '';
    partialRef.current = '';

    if (!text) {
      return;
    }

    // Free the microphone before the reply is spoken, otherwise the recogniser
    // would capture the app's own voice.
    cancelSpeech();
    await runTurn(text);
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
          // Some engines return an empty final after a stop; keep the partial
          // rather than silently dropping the sentence.
          const text = activity.text.trim() || partialRef.current.trim();
          if (text) {
            pendingRef.current = appendUtterance(pendingRef.current, text);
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
      startSpeech({continuous: true});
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
    if (ttsSpeaking) {
      stopTts();
    }
    await startSpeech({continuous: true});
  }, [cancelPending, clearSilenceTimer, startSpeech, stopTts, ttsSpeaking]);

  const startHandsFree = useCallback(async () => {
    handsFreeRef.current = true;
    setHandsFree(true);
    await startListening();
  }, [startListening]);

  const stop = useCallback(() => {
    handsFreeRef.current = false;
    setHandsFree(false);
    setAwaitingSpeech(false);
    awaitingFinalRef.current = false;
    clearSilenceTimer();
    cancelPending();
    setThinking(false);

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
    stopSpeech,
    stopTts,
    ttsSpeaking,
  ]);

  const toggleMic = useCallback(async () => {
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

    if (thinking || ttsSpeaking) {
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
    pendingRef.current = '';
    partialRef.current = '';
    if (ttsSpeaking) {
      stopTts();
    }
    clearSpeech();
  }, [
    cancelPending,
    clearSilenceTimer,
    clearSpeech,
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
  };
}

export type UseVoiceAssistant = ReturnType<typeof useVoiceAssistant>;
