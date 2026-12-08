import {useCallback, useEffect, useRef, useState} from 'react';
import {ChatError, postChat} from '../api/chat';
import type {AssistantPhase} from '../types/assistant';
import {useSpeechToText, type SpeechFinalResult} from './useSpeechToText';
import {useTextToSpeech} from './useTextToSpeech';

/** One spoken turn: microphone, Gemini, then the reply read aloud. */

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

  // Only one request may be in flight. A new turn, Stop, or a screen unmount
  // aborts the previous one so a late answer cannot speak over the next turn.
  const abortRef = useRef<AbortController | null>(null);

  const cancelPending = useCallback(() => {
    const controller = abortRef.current;
    abortRef.current = null;
    controller?.abort();
  }, []);

  const runTurn = useCallback(
    async (result: SpeechFinalResult) => {
      const text = result.text.trim();
      if (!text) {
        return;
      }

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
      } catch (caught) {
        setThinking(false);
        if (controller.signal.aborted) {
          return;
        }
        if (caught instanceof ChatError && caught.code === 'cancelled') {
          return;
        }
        setAssistantError(describeChatError(caught));
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null;
        }
      }
    },
    [cancelPending, speakReply],
  );

  const speech = useSpeechToText({onFinalResult: runTurn});
  const {
    start: startSpeech,
    stop: stopSpeech,
    clear: clearSpeech,
    isActive: speechActive,
    status: speechStatus,
    error: speechError,
  } = speech;

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const startListening = useCallback(async () => {
    cancelPending();
    setThinking(false);
    setAssistantError(null);
    if (ttsSpeaking) {
      stopTts();
    }
    await startSpeech();
  }, [cancelPending, startSpeech, stopTts, ttsSpeaking]);

  const stop = useCallback(() => {
    cancelPending();
    setThinking(false);
    if (ttsSpeaking) {
      stopTts();
      return;
    }
    if (speechActive || speechStatus === 'processing') {
      stopSpeech();
    }
  }, [
    cancelPending,
    speechActive,
    speechStatus,
    stopSpeech,
    stopTts,
    ttsSpeaking,
  ]);

  const toggleMic = useCallback(async () => {
    if (speechActive || speechStatus === 'processing') {
      stopSpeech();
      return;
    }
    if (!thinking && !ttsSpeaking) {
      await startListening();
    }
  }, [speechActive, speechStatus, startListening, stopSpeech, thinking, ttsSpeaking]);

  const clearConversation = useCallback(() => {
    cancelPending();
    setThinking(false);
    setReply('');
    setAssistantError(null);
    if (ttsSpeaking) {
      stopTts();
    }
    clearSpeech();
  }, [cancelPending, clearSpeech, stopTts, ttsSpeaking]);

  const error = speechError ?? assistantError ?? ttsError;

  const phase: AssistantPhase = ttsSpeaking
    ? 'speaking'
    : thinking
      ? 'thinking'
      : speechActive || speechStatus === 'processing'
        ? 'listening'
        : error
          ? 'error'
          : 'idle';

  return {
    speech,
    tts,
    phase,
    reply,
    error,
    thinking,
    startListening,
    toggleMic,
    stop,
    clearConversation,
    ttsProgress,
  };
}

export type UseVoiceAssistant = ReturnType<typeof useVoiceAssistant>;
