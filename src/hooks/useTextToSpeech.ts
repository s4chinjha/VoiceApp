import {useCallback, useEffect, useRef, useState} from 'react';
import {
  TextToSpeech,
  TtsEvents,
  onTtsEvent,
  type TtsEngine,
  type TtsErrorPayload,
  type TtsInitResult,
  type TtsLanguage,
  type TtsPreviewFinishedPayload,
  type TtsProgressPayload,
  type TtsUtterancePayload,
  type TtsVoice,
} from 'react-native-native-text-to-speech';
import {ratio} from '../utils/numbers';
import {splitForSpeech} from '../utils/text';
import {chooseVoice, languageVoiceKey} from '../utils/ttsVoices';

const MAX_CHUNK = 3500;

function describeTtsError(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as {code?: string; message?: string};
    if (candidate.code === 'TTS_NOT_INITIALIZED') {
      return 'The text-to-speech engine is not ready yet.';
    }
    if (candidate.code === 'EMPTY_TEXT') {
      return 'Type something to speak first.';
    }
    if (candidate.message) {
      return candidate.message;
    }
  }
  return 'The text-to-speech engine reported an error.';
}

function languageFailure(code: string): string {
  switch (code) {
    case 'missing_data':
      return 'This language is supported but its voice data is not installed. Install it from the Android text-to-speech settings.';
    case 'not_supported':
      return 'The installed engine does not support this language.';
    case 'not_initialized':
      return 'The engine is not initialised yet.';
    default:
      return 'The engine refused this language.';
  }
}

function chooseLanguage(languages: TtsLanguage[], preferredTag: string): TtsLanguage | null {
  if (languages.length === 0) {
    return null;
  }
  const exact = languages.find(
    language => language.tag.toLowerCase() === preferredTag.toLowerCase(),
  );
  if (exact) {
    return exact;
  }
  const sameLanguage = languages.find(
    language =>
      language.tag.split('-')[0].toLowerCase() === preferredTag.split('-')[0].toLowerCase(),
  );
  return sameLanguage ?? languages[0];
}

export function useTextToSpeech() {
  const [initialising, setInitialising] = useState(true);
  const [init, setInit] = useState<TtsInitResult | null>(null);
  const [engines, setEngines] = useState<TtsEngine[]>([]);
  const [engineName, setEngineName] = useState('');
  const [languages, setLanguages] = useState<TtsLanguage[]>([]);
  const [languageTag, setLanguageTag] = useState('');
  const [voices, setVoices] = useState<TtsVoice[]>([]);
  const [voiceName, setVoiceName] = useState('');
  const [rate, setRate] = useState(1);
  const [pitch, setPitch] = useState(1);
  const [speaking, setSpeaking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [previewingVoice, setPreviewingVoice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [voicesLoading, setVoicesLoading] = useState(false);

  // Chunk bookkeeping for text longer than one Android utterance. Android
  // reports progress and completion per utterance, so `completed` fires once
  // per chunk and `end` is an offset inside the current chunk, not the whole
  // text. Without this, the UI would claim playback finished after chunk one.
  const chunkLengthsRef = useRef<number[]>([]);
  const chunkIndexRef = useRef(0);
  const spokenCharsRef = useRef(0);
  const totalCharsRef = useRef(0);
  // True while the assistant is still adding sentences to the queue. A chunk
  // can finish before the next sentence arrives, so completion alone does not
  // mean the reply has finished speaking.
  const replyOpenRef = useRef(false);
  // Voices the user picked, keyed by normalised language tag. Switching reply
  // language restores the voice picked for that language instead of falling
  // back to the engine default every time.
  const rememberedVoicesRef = useRef<Record<string, string>>({});

  const resetChunkState = useCallback(() => {
    chunkLengthsRef.current = [];
    chunkIndexRef.current = 0;
    spokenCharsRef.current = 0;
    totalCharsRef.current = 0;
  }, []);

  /**
   * Applies a language and the engine's preferred voice for it. Returns false
   * instead of throwing so the caller can decide whether a failure is fatal.
   */
  const applyLanguage = useCallback(
    async (tag: string, reportFailure: boolean): Promise<boolean> => {
      const result = await TextToSpeech.setLanguage(tag);
      if (!result.success) {
        if (reportFailure) {
          setError(languageFailure(result.code));
        }
        return false;
      }

      const activeTag = result.languageTag || tag;
      setLanguageTag(activeTag);
      setVoicesLoading(true);
      try {
        const list = await TextToSpeech.getVoices(activeTag);
        setVoices(list);
        const key = languageVoiceKey(activeTag);
        const remembered = rememberedVoicesRef.current[key];
        const preferred = chooseVoice(list, activeTag, remembered);
        if (remembered && preferred?.name !== remembered) {
          delete rememberedVoicesRef.current[key];
        }

        if (preferred) {
          const selection = await TextToSpeech.setVoice(preferred.name);
          setVoiceName(selection.success ? selection.voiceName : '');
        } else {
          setVoiceName('');
        }
      } finally {
        setVoicesLoading(false);
      }
      return true;
    },
    [],
  );

  const bootstrap = useCallback(
    async (targetEngine: string) => {
      setInitialising(true);
      setError(null);
      try {
        const result = await TextToSpeech.initialize(targetEngine);
        setInit(result);

        if (!result.success) {
          setError('Android could not initialise the text-to-speech engine.');
          return;
        }

        setRate(result.rate);
        setPitch(result.pitch);

        const [engineList, languageList] = await Promise.all([
          TextToSpeech.getEngines(),
          TextToSpeech.getLanguages(),
        ]);
        setEngines(engineList);
        setLanguages(languageList);

        const preferred = chooseLanguage(languageList, result.defaultLanguageTag);
        if (!preferred) {
          setError('The installed engine reported no languages.');
          return;
        }
        await applyLanguage(preferred.tag, true);
      } catch (caught) {
        setError(describeTtsError(caught));
      } finally {
        setInitialising(false);
      }
    },
    [applyLanguage],
  );

  useEffect(() => {
    void bootstrap(engineName);
  }, [bootstrap, engineName]);

  useEffect(() => {
    const subscriptions = [
      onTtsEvent<TtsUtterancePayload>(TtsEvents.started, () => {
        setSpeaking(true);
      }),
      onTtsEvent<TtsProgressPayload>(TtsEvents.progress, payload => {
        if (!payload) {
          return;
        }
        const total = totalCharsRef.current;
        if (total <= 0) {
          return;
        }
        const chunkLength = chunkLengthsRef.current[chunkIndexRef.current] ?? total;
        const within = Math.min(Math.max(payload.end, 0), chunkLength || total);
        setProgress(ratio(spokenCharsRef.current + within, total));
      }),
      onTtsEvent<TtsUtterancePayload>(TtsEvents.completed, () => {
        const lengths = chunkLengthsRef.current;
        if (lengths.length === 0) {
          // Nothing queued by `speak`, so this was a voice preview.
          setSpeaking(false);
          setProgress(0);
          return;
        }

        spokenCharsRef.current += lengths[chunkIndexRef.current] ?? 0;
        chunkIndexRef.current += 1;

        if (chunkIndexRef.current >= lengths.length) {
          if (replyOpenRef.current) {
            // The queue is empty for now, but the reply is still streaming.
            setProgress(1);
          } else {
            setSpeaking(false);
            setProgress(0);
            resetChunkState();
          }
        } else {
          setProgress(ratio(spokenCharsRef.current, totalCharsRef.current));
        }
      }),
      onTtsEvent(TtsEvents.stopped, () => {
        replyOpenRef.current = false;
        setSpeaking(false);
        setProgress(0);
        resetChunkState();
      }),
      onTtsEvent<TtsErrorPayload>(TtsEvents.error, payload => {
        replyOpenRef.current = false;
        setSpeaking(false);
        setProgress(0);
        setPreviewingVoice(null);
        resetChunkState();
        setError(payload?.message || 'The engine reported an error while speaking.');
      }),
      onTtsEvent<TtsPreviewFinishedPayload>(TtsEvents.previewFinished, () => {
        setPreviewingVoice(null);
      }),
    ];

    return () => {
      subscriptions.forEach(subscription => subscription.remove());
    };
  }, [resetChunkState]);

  const selectLanguage = useCallback(
    async (tag: string) => {
      setError(null);
      await applyLanguage(tag, true);
    },
    [applyLanguage],
  );

  /**
   * Switches the voice for the assistant's reply without reporting a failure.
   * A missing Hindi voice should not stop the loop or hide the answer; the
   * reply is then spoken with the previous voice instead.
   */
  const prepareLanguage = useCallback(
    async (tag: string): Promise<boolean> => {
      try {
        return await applyLanguage(tag, false);
      } catch {
        return false;
      }
    },
    [applyLanguage],
  );

  const selectVoice = useCallback(
    async (name: string) => {
      setError(null);
      try {
        const result = await TextToSpeech.setVoice(name);
        if (result.success) {
          setVoiceName(result.voiceName);
          const tag = result.languageTag || languageTag;
          if (tag) {
            rememberedVoicesRef.current[languageVoiceKey(tag)] =
              result.voiceName;
          }
        } else {
          setError('The engine could not select that voice.');
        }
      } catch (caught) {
        setError(describeTtsError(caught));
      }
    },
    [languageTag],
  );

  const refreshVoices = useCallback(async () => {
    if (!languageTag) {
      return;
    }
    setVoicesLoading(true);
    try {
      setVoices(await TextToSpeech.getVoices(languageTag));
    } catch (caught) {
      setError(describeTtsError(caught));
    } finally {
      setVoicesLoading(false);
    }
  }, [languageTag]);

  const changeRate = useCallback((value: number) => {
    setRate(value);
    TextToSpeech.setSpeechRate(value);
  }, []);

  const changePitch = useCallback((value: number) => {
    setPitch(value);
    TextToSpeech.setPitch(value);
  }, []);

  const speak = useCallback(async (text: string) => {
    const chunks = splitForSpeech(text, MAX_CHUNK);
    if (chunks.length === 0) {
      setError('Type something to speak first.');
      return;
    }
    setError(null);
    chunkLengthsRef.current = chunks.map(chunk => chunk.length);
    chunkIndexRef.current = 0;
    spokenCharsRef.current = 0;
    totalCharsRef.current = chunks.join(' ').length;
    setProgress(0);
    setSpeaking(true);
    try {
      for (let index = 0; index < chunks.length; index += 1) {
        await TextToSpeech.speak(chunks[index], index > 0);
      }
    } catch (caught) {
      setSpeaking(false);
      resetChunkState();
      setError(describeTtsError(caught));
    }
  }, [resetChunkState]);

  /**
   * Starts a streamed reply. The engine is marked as speaking immediately, so
   * the UI does not fall back to "Thinking" in the gap before the first
   * sentence reaches it.
   */
  const beginReply = useCallback(() => {
    resetChunkState();
    replyOpenRef.current = true;
    setError(null);
    setProgress(0);
    setSpeaking(true);
  }, [resetChunkState]);

  /**
   * Queues one sentence behind whatever is already playing. Unlike `speak`,
   * this never flushes the queue, so sentences do not cut each other off.
   */
  const appendReply = useCallback(async (text: string) => {
    if (!replyOpenRef.current) {
      return;
    }
    const chunks = splitForSpeech(text, MAX_CHUNK);
    if (chunks.length === 0) {
      return;
    }

    for (const chunk of chunks) {
      if (!replyOpenRef.current) {
        return;
      }
      chunkLengthsRef.current.push(chunk.length);
      totalCharsRef.current += chunk.length;
      try {
        await TextToSpeech.speak(chunk, true);
      } catch (caught) {
        replyOpenRef.current = false;
        setSpeaking(false);
        resetChunkState();
        setError(describeTtsError(caught));
        return;
      }
    }
  }, [resetChunkState]);

  /**
   * Says that no more sentences will be added. If the queue is already empty,
   * this ends the speaking state now; otherwise the last completion event
   * does it.
   */
  const endReply = useCallback(() => {
    replyOpenRef.current = false;
    if (chunkIndexRef.current >= chunkLengthsRef.current.length) {
      setSpeaking(false);
      setProgress(0);
      resetChunkState();
    }
  }, [resetChunkState]);

  const stop = useCallback(() => {
    replyOpenRef.current = false;
    TextToSpeech.stop();
    setSpeaking(false);
    setProgress(0);
    resetChunkState();
  }, [resetChunkState]);

  const preview = useCallback(async (name: string, sample: string) => {
    setError(null);
    setPreviewingVoice(name);
    try {
      await TextToSpeech.previewVoice(name, sample);
    } catch (caught) {
      setPreviewingVoice(null);
      setError(describeTtsError(caught));
    }
  }, []);

  const restoreDefaults = useCallback(async () => {
    setError(null);
    try {
      const settings = await TextToSpeech.restoreDefaults();
      rememberedVoicesRef.current = {};
      setRate(settings.rate);
      setPitch(settings.pitch);
      if (settings.languageTag) {
        await applyLanguage(settings.languageTag, true);
      }
    } catch (caught) {
      setError(describeTtsError(caught));
    }
  }, [applyLanguage]);

  const changeEngine = useCallback(
    (name: string) => {
      setError(null);
      setEngineName(name);
    },
    [],
  );

  return {
    initialising,
    init,
    engines,
    engineName,
    changeEngine,
    languages,
    languageTag,
    voices,
    voiceName,
    voicesLoading,
    rate,
    pitch,
    speaking,
    progress,
    previewingVoice,
    error,
    selectLanguage,
    prepareLanguage,
    selectVoice,
    refreshVoices,
    changeRate,
    changePitch,
    speak,
    beginReply,
    appendReply,
    endReply,
    stop,
    preview,
    restoreDefaults,
  };
}

export type UseTextToSpeech = ReturnType<typeof useTextToSpeech>;
