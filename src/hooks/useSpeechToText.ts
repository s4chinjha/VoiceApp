import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {PermissionsAndroid} from 'react-native';
import {
  SpeechToText,
  SpeechEvents,
  onSpeechEvent,
  type SpeechCapabilities,
  type SpeechErrorPayload,
  type SpeechFinalResultPayload,
  type SpeechLocale,
  type SpeechPartialResultPayload,
  type SpeechVolumePayload,
} from 'react-native-native-speech-to-text';
import type {SpeechStatus} from '../types/speech';

function describeSpeechError(error: unknown): string {
  if (typeof error === 'object' && error !== null) {
    const candidate = error as {code?: string; message?: string};
    switch (candidate.code) {
      case 'PERMISSION_DENIED':
        return 'Microphone permission is required. Grant it in Android settings, then try again.';
      case 'SERVICE_UNAVAILABLE':
        return 'No Android speech recognition service is installed or enabled on this device.';
      case 'ON_DEVICE_UNAVAILABLE':
        return 'On-device recognition is not available on this device. Turn off the on-device switch.';
      case 'RECOGNIZER_BUSY':
        return 'The recogniser is busy. Stop the current session first.';
      default:
        break;
    }
    if (candidate.message) {
      return candidate.message;
    }
  }
  return 'Android speech recognition could not start.';
}

async function requestMicrophonePermission(): Promise<boolean> {
  const result = await PermissionsAndroid.request(
    PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
    {
      title: 'Microphone access',
      message:
        'Voice App records audio only while speech recognition is running, and sends it to the recogniser you selected.',
      buttonPositive: 'Allow',
      buttonNegative: 'Not now',
    },
  );
  return result === PermissionsAndroid.RESULTS.GRANTED;
}

function chooseLanguage(
  serviceLocales: SpeechLocale[],
  deviceLocales: SpeechLocale[],
  current: string,
): string {
  if (current) {
    return current;
  }
  for (const device of deviceLocales) {
    const match = serviceLocales.find(
      locale => locale.tag.toLowerCase() === device.tag.toLowerCase(),
    );
    if (match) {
      return match.tag;
    }
  }
  const online = serviceLocales.find(locale => locale.online);
  if (online) {
    return online.tag;
  }
  if (serviceLocales.length > 0) {
    return serviceLocales[0].tag;
  }
  if (deviceLocales.length > 0) {
    return deviceLocales[0].tag;
  }
  return '';
}

/**
 * Everything the recogniser reports, in the order the screen can react to it.
 * `final` is emitted even when the text is empty, because a stop request with
 * no speech still ends the pending session.
 */
export type SpeechActivity =
  | {type: 'ready'}
  | {type: 'speechDetected'}
  | {type: 'partial'; text: string}
  | {type: 'endOfSpeech'}
  | {type: 'final'; text: string; languageTag: string}
  | {type: 'cancelled'}
  | {type: 'error'; code: string; message: string};

/**
 * Per-session overrides. The assistant passes its language choice here, so a
 * mode change does not have to mutate the picker state inside this hook.
 */
export type SpeechStartOptions = {
  continuous?: boolean;
  languageTag?: string;
  languageDetection?: boolean;
  languageDetectionAllowedLanguages?: string[];
};

type UseSpeechToTextOptions = {
  /**
   * Called for every recogniser event. Kept in a ref so the native listeners
   * never have to be re-registered when the caller passes a new function each
   * render.
   */
  onActivity?: (activity: SpeechActivity) => void;
  /**
   * Events from the interruption monitor that listens while the reply is read
   * aloud. They are kept away from the normal screen state until the caller
   * adopts the session.
   */
  onBargeIn?: (activity: SpeechActivity) => void;
  /**
   * Events from the wake-word listener. They are filtered away from the
   * normal screen state until the wake word is detected.
   */
  onWake?: (activity: SpeechActivity) => void;
  /**
   * Runs right before a normal or wake-word capture starts, once microphone
   * permission is granted. The host app uses it to stop playback. Errors are
   * ignored so playback coordination never blocks capture.
   */
  beforeCapture?: () => void;
};

export function useSpeechToText(options: UseSpeechToTextOptions = {}) {
  const onActivityRef = useRef(options.onActivity);
  const onBargeInRef = useRef(options.onBargeIn);
  const onWakeRef = useRef(options.onWake);
  const beforeCaptureRef = useRef(options.beforeCapture);
  // True while the native session is the interruption monitor. Its events are
  // forwarded to `onBargeIn` instead of changing the listening UI.
  const monitorRef = useRef(false);
  // Incremented whenever a monitor is replaced or dropped. A late native
  // start rejection must not clear a newer monitor.
  const monitorIdRef = useRef(0);
  // True while events belong to the wake-word listener. `wakeActiveRef` is
  // cleared quietly when it is cancelled, but `wakeRef` can stay set long
  // enough to filter a late result until the next normal session starts.
  const wakeRef = useRef(false);
  const wakeActiveRef = useRef(false);
  const wakeIdRef = useRef(0);

  useEffect(() => {
    onActivityRef.current = options.onActivity;
  }, [options.onActivity]);

  useEffect(() => {
    onBargeInRef.current = options.onBargeIn;
  }, [options.onBargeIn]);

  useEffect(() => {
    onWakeRef.current = options.onWake;
  }, [options.onWake]);

  useEffect(() => {
    beforeCaptureRef.current = options.beforeCapture;
  }, [options.beforeCapture]);

  const runBeforeCapture = useCallback(() => {
    try {
      beforeCaptureRef.current?.();
    } catch {
      // Playback coordination must not prevent microphone capture.
    }
  }, []);

  const [capabilities, setCapabilities] = useState<SpeechCapabilities | null>(null);
  const [serviceLocales, setServiceLocales] = useState<SpeechLocale[]>([]);
  const [deviceLocales, setDeviceLocales] = useState<SpeechLocale[]>([]);
  const [languageTag, setLanguageTag] = useState('');
  const [manualLanguageTag, setManualLanguageTag] = useState('');
  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [partialText, setPartialText] = useState('');
  const [transcript, setTranscript] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [volume, setVolume] = useState(0);
  const [partialResultsEnabled, setPartialResultsEnabled] = useState(true);
  const [onDeviceEnabled, setOnDeviceEnabled] = useState(false);
  const [continuous, setContinuous] = useState(false);
  const [localesLoading, setLocalesLoading] = useState(true);
  const [starting, setStarting] = useState(false);

  const refresh = useCallback(async () => {
    setLocalesLoading(true);
    try {
      const caps = await SpeechToText.getCapabilities();
      setCapabilities(caps);

      const devices = await SpeechToText.getDeviceLocales();
      setDeviceLocales(devices);

      let supported: SpeechLocale[] = [];
      if (caps.languagesQueryable) {
        try {
          supported = await SpeechToText.getSupportedLocales();
        } catch {
          // The service can refuse the query; the UI then falls back to
          // device locales plus a manual BCP-47 tag.
          supported = [];
        }
      }
      setServiceLocales(supported);
      setLanguageTag(previous => chooseLanguage(supported, devices, previous));
    } catch (caught) {
      setError(describeSpeechError(caught));
    } finally {
      setLocalesLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    const subscriptions = [
      onSpeechEvent(SpeechEvents.ready, () => {
        if (monitorRef.current || wakeRef.current) {
          return;
        }
        setError(null);
        setStatus('listening');
        onActivityRef.current?.({type: 'ready'});
      }),
      onSpeechEvent<SpeechVolumePayload>(SpeechEvents.volume, payload => {
        if (monitorRef.current || wakeRef.current) {
          return;
        }
        setVolume(payload?.rms ?? 0);
      }),
      onSpeechEvent(SpeechEvents.speechDetected, () => {
        if (monitorRef.current || wakeRef.current) {
          return;
        }
        setStatus('speechDetected');
        onActivityRef.current?.({type: 'speechDetected'});
      }),
      onSpeechEvent(SpeechEvents.endOfSpeech, () => {
        if (monitorRef.current || wakeRef.current) {
          return;
        }
        setVolume(0);
        setStatus('processing');
        onActivityRef.current?.({type: 'endOfSpeech'});
      }),
      onSpeechEvent<SpeechPartialResultPayload>(SpeechEvents.partialResult, payload => {
        const text = payload?.text ?? '';
        if (monitorRef.current) {
          onBargeInRef.current?.({type: 'partial', text});
          return;
        }
        if (wakeRef.current) {
          return;
        }
        setPartialText(text);
        onActivityRef.current?.({type: 'partial', text});
      }),
      onSpeechEvent<SpeechFinalResultPayload>(SpeechEvents.finalResult, payload => {
        const text = (payload?.text ?? '').trim();
        const detectedLanguageTag = payload?.languageTag ?? '';
        if (monitorRef.current) {
          onBargeInRef.current?.({
            type: 'final',
            text,
            languageTag: detectedLanguageTag,
          });
          return;
        }
        if (wakeRef.current) {
          if (wakeActiveRef.current) {
            onWakeRef.current?.({
              type: 'final',
              text,
              languageTag: detectedLanguageTag,
            });
          }
          return;
        }
        if (text) {
          setTranscript(previous => (previous ? `${previous} ${text}` : text));
        }
        setPartialText('');
        setVolume(0);
        setStatus('completed');
        onActivityRef.current?.({
          type: 'final',
          text,
          languageTag: detectedLanguageTag,
        });
      }),
      onSpeechEvent(SpeechEvents.cancelled, () => {
        // The host went to the background, or the session was dropped without
        // a final result. The microphone is already released natively.
        if (monitorRef.current) {
          monitorRef.current = false;
          monitorIdRef.current += 1;
          onBargeInRef.current?.({type: 'cancelled'});
          return;
        }
        if (wakeRef.current) {
          const wasActive = wakeActiveRef.current;
          wakeRef.current = false;
          wakeActiveRef.current = false;
          wakeIdRef.current += 1;
          if (wasActive) {
            onWakeRef.current?.({type: 'cancelled'});
          }
          return;
        }
        setPartialText('');
        setVolume(0);
        setStatus('idle');
        onActivityRef.current?.({type: 'cancelled'});
      }),
      onSpeechEvent<SpeechErrorPayload>(SpeechEvents.error, payload => {
        const message = payload?.message || 'Speech recognition reported an error.';
        if (monitorRef.current) {
          monitorRef.current = false;
          monitorIdRef.current += 1;
          onBargeInRef.current?.({
            type: 'error',
            code: payload?.code ?? 'UNKNOWN',
            message,
          });
          return;
        }
        if (wakeRef.current) {
          const wasActive = wakeActiveRef.current;
          wakeRef.current = false;
          wakeActiveRef.current = false;
          wakeIdRef.current += 1;
          if (wasActive) {
            onWakeRef.current?.({
              type: 'error',
              code: payload?.code ?? 'UNKNOWN',
              message,
            });
          }
          return;
        }
        setPartialText('');
        setVolume(0);
        setStatus('error');
        setError(message);
        onActivityRef.current?.({
          type: 'error',
          code: payload?.code ?? 'UNKNOWN',
          message,
        });
      }),
    ];

    return () => {
      subscriptions.forEach(subscription => subscription.remove());
    };
  }, []);

  useEffect(() => {
    return () => {
      if (monitorRef.current) {
        monitorRef.current = false;
        monitorIdRef.current += 1;
        SpeechToText.cancelBargeIn();
      }
      if (wakeRef.current) {
        wakeRef.current = false;
        wakeActiveRef.current = false;
        wakeIdRef.current += 1;
        SpeechToText.cancelWake();
      }
    };
  }, []);

  const effectiveLanguage = useMemo(() => {
    if (capabilities?.languagesQueryable) {
      return languageTag;
    }
    const manual = manualLanguageTag.trim();
    if (manual) {
      return manual;
    }
    return deviceLocales[0]?.tag ?? '';
  }, [capabilities?.languagesQueryable, languageTag, manualLanguageTag, deviceLocales]);

  const start = useCallback(async (startOptions: SpeechStartOptions = {}) => {
    if (starting) {
      return;
    }
    const wasWake = wakeRef.current;
    wakeRef.current = false;
    wakeActiveRef.current = false;
    wakeIdRef.current += 1;
    if (wasWake) {
      SpeechToText.cancelWake();
    }
    monitorRef.current = false;
    monitorIdRef.current += 1;
    setStarting(true);
    setError(null);
    try {
      const granted = await requestMicrophonePermission();
      if (!granted) {
        setStatus('error');
        setError(
          'Microphone permission was denied. Enable it in Android settings → Apps → Voice App → Permissions.',
        );
        return;
      }

      runBeforeCapture();
      setPartialText('');
      setStatus('listening');
      await SpeechToText.startListening({
        languageTag: startOptions.languageTag ?? effectiveLanguage,
        partialResults: partialResultsEnabled,
        preferOffline: onDeviceEnabled,
        useOnDevice: onDeviceEnabled && Boolean(capabilities?.onDeviceAvailable),
        continuous: startOptions.continuous ?? continuous,
        languageDetection: startOptions.languageDetection ?? false,
        languageDetectionAllowedLanguages:
          startOptions.languageDetectionAllowedLanguages ?? [],
        bargeIn: false,
        keepAlive: false,
      });
    } catch (caught) {
      setStatus('error');
      setError(describeSpeechError(caught));
    } finally {
      setStarting(false);
    }
  }, [
    capabilities?.onDeviceAvailable,
    continuous,
    effectiveLanguage,
    onDeviceEnabled,
    partialResultsEnabled,
    runBeforeCapture,
    starting,
  ]);

  /**
   * Starts the interruption monitor: a continuous session that runs while the
   * reply is read aloud. The native side keeps text-to-speech playing; events
   * go to `onBargeIn` instead of the listening state until `adopt` is called.
   */
  const startMonitor = useCallback(
    async (startOptions: SpeechStartOptions = {}) => {
      if (monitorRef.current) {
        return;
      }
      const id = monitorIdRef.current + 1;
      monitorIdRef.current = id;
      monitorRef.current = true;
      wakeRef.current = false;
      wakeActiveRef.current = false;
      wakeIdRef.current += 1;
      try {
        await SpeechToText.startListening({
          languageTag: startOptions.languageTag ?? effectiveLanguage,
          partialResults: true,
          preferOffline: false,
          useOnDevice: false,
          continuous: true,
          languageDetection: startOptions.languageDetection ?? false,
          languageDetectionAllowedLanguages:
            startOptions.languageDetectionAllowedLanguages ?? [],
          bargeIn: true,
          keepAlive: false,
        });
      } catch {
        // No interruption detection for this reply. Playback continues, and the
        // mic and Stop buttons still work.
        if (monitorIdRef.current === id) {
          monitorRef.current = false;
        }
      }
    },
    [effectiveLanguage],
  );

  /**
   * Starts the in-app wake-word listener. It is a continuous, filtered session
   * whose recoverable silence errors restart quietly without updating the
   * screen. Returns `started`, `denied` (permission missing) or `failed` (a
   * transient start error the caller may retry).
   */
  const startWake = useCallback(
    async (
      startOptions: SpeechStartOptions = {},
    ): Promise<'started' | 'denied' | 'failed'> => {
      if (wakeActiveRef.current) {
        return 'started';
      }
      monitorRef.current = false;
      monitorIdRef.current += 1;
      const id = wakeIdRef.current + 1;
      wakeIdRef.current = id;
      wakeRef.current = true;
      wakeActiveRef.current = true;

      try {
        const granted = await requestMicrophonePermission();
        if (!granted) {
          if (wakeIdRef.current === id) {
            wakeRef.current = false;
            wakeActiveRef.current = false;
          }
          setError(
            'Microphone permission is required for the wake word. Grant it in Android settings → Apps → Voice App → Permissions.',
          );
          return 'denied';
        }
        if (wakeIdRef.current !== id) {
          return 'failed';
        }

        runBeforeCapture();
        await SpeechToText.startListening({
          languageTag: startOptions.languageTag ?? effectiveLanguage,
          partialResults: false,
          preferOffline: false,
          useOnDevice: false,
          continuous: true,
          languageDetection: startOptions.languageDetection ?? false,
          languageDetectionAllowedLanguages:
            startOptions.languageDetectionAllowedLanguages ?? [],
          bargeIn: false,
          keepAlive: true,
        });
        // A replacement session or cancel may have started while the native
        // start call was pending. Do not claim this old request started it.
        if (wakeIdRef.current !== id) {
          return 'failed';
        }
        setError(null);
        return 'started';
      } catch {
        if (wakeIdRef.current === id) {
          wakeRef.current = false;
          wakeActiveRef.current = false;
        }
        return 'failed';
      }
    },
    [effectiveLanguage, runBeforeCapture],
  );

  /** Stops the wake-word listener quietly, with no cancellation event. */
  const stopWake = useCallback(() => {
    if (!wakeRef.current && !wakeActiveRef.current) {
      return;
    }
    wakeActiveRef.current = false;
    wakeIdRef.current += 1;
    SpeechToText.cancelWake();
  }, []);

  /** Records a question captured together with the wake word in the transcript. */
  const noteUtterance = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    setTranscript(previous => (previous ? `${previous} ${trimmed}` : trimmed));
    setPartialText('');
    setVolume(0);
    setStatus('completed');
    setError(null);
  }, []);

  /** Turns the monitor into the normal session, keeping the audio it has. */
  const adopt = useCallback((heard: string) => {
    monitorRef.current = false;
    monitorIdRef.current += 1;
    wakeRef.current = false;
    wakeActiveRef.current = false;
    wakeIdRef.current += 1;
    setStatus('listening');
    setError(null);
    setStarting(false);
    if (heard) {
      setPartialText(heard);
      onActivityRef.current?.({type: 'partial', text: heard});
    }
  }, []);

  /** Adopts a monitor whose utterance already ended with a final result. */
  const adoptFinal = useCallback((text: string, detectedLanguageTag: string) => {
    monitorRef.current = false;
    monitorIdRef.current += 1;
    wakeRef.current = false;
    wakeActiveRef.current = false;
    wakeIdRef.current += 1;
    const trimmed = text.trim();
    if (trimmed) {
      setTranscript(previous => (previous ? `${previous} ${trimmed}` : trimmed));
    }
    setPartialText('');
    setVolume(0);
    setStatus('completed');
    setError(null);
    setStarting(false);
    onActivityRef.current?.({
      type: 'final',
      text: trimmed,
      languageTag: detectedLanguageTag,
    });
  }, []);

  /**
   * Ends the monitor without telling the screen about a cancellation.
   *
   * `monitorRef` deliberately stays set until the next normal `start` or
   * `adopt`. A result that was already on its way when the monitor was
   * cancelled is then still filtered as possible echo instead of turning into
   * a normal final and being sent to the backend.
   */
  const stopMonitor = useCallback(() => {
    if (!monitorRef.current) {
      return;
    }
    monitorIdRef.current += 1;
    SpeechToText.cancelBargeIn();
  }, []);

  const stop = useCallback(() => {
    setStatus('processing');
    SpeechToText.stopListening();
  }, []);

  const cancel = useCallback(() => {
    SpeechToText.cancelListening();
    setPartialText('');
    setVolume(0);
    setStatus('idle');
  }, []);

  const clear = useCallback(() => {
    // Do not leave the recogniser running while the UI claims to be idle.
    // A session that is finalising after Stop is dropped too, so a late final
    // result cannot refill a cleared screen or start a new turn.
    if (monitorRef.current) {
      monitorRef.current = false;
      monitorIdRef.current += 1;
      SpeechToText.cancelBargeIn();
    } else if (
      !wakeRef.current &&
      (status === 'listening' ||
        status === 'speechDetected' ||
        status === 'processing' ||
        status === 'completed')
    ) {
      SpeechToText.cancelListening();
    }
    setTranscript('');
    setPartialText('');
    setVolume(0);
    setStatus('idle');
    setError(null);
  }, [status]);

  const isActive = status === 'listening' || status === 'speechDetected';

  const toggle = useCallback(() => {
    if (isActive) {
      stop();
    } else {
      void start();
    }
  }, [isActive, start, stop]);

  const downloadModel = useCallback(async () => {
    const tag = effectiveLanguage;
    if (!tag) {
      setError('Select a language before downloading a model.');
      return;
    }
    try {
      await SpeechToText.downloadLanguageModel(tag);
      await refresh();
    } catch (caught) {
      setError(describeSpeechError(caught));
    }
  }, [effectiveLanguage, refresh]);

  return {
    capabilities,
    serviceLocales,
    deviceLocales,
    languages: capabilities?.languagesQueryable ? serviceLocales : deviceLocales,
    languageTag,
    setLanguageTag,
    manualLanguageTag,
    setManualLanguageTag,
    effectiveLanguage,
    status,
    partialText,
    transcript,
    error,
    volume,
    isActive,
    starting,
    localesLoading,
    partialResultsEnabled,
    setPartialResultsEnabled,
    onDeviceEnabled,
    setOnDeviceEnabled,
    continuous,
    setContinuous,
    refresh,
    start,
    startMonitor,
    startWake,
    stopWake,
    noteUtterance,
    adopt,
    adoptFinal,
    stopMonitor,
    stop,
    cancel,
    clear,
    toggle,
    downloadModel,
  };
}

export type UseSpeechToText = ReturnType<typeof useSpeechToText>;
