import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {PermissionsAndroid} from 'react-native';
import {SpeechToText} from 'react-native-native-speech-to-text';
import {useSpeechToText} from '../src/hooks/useSpeechToText';

jest.mock('react-native', () => ({
  DeviceEventEmitter: {addListener: jest.fn(() => ({remove: jest.fn()}))},
  PermissionsAndroid: {
    request: jest.fn(),
    PERMISSIONS: {RECORD_AUDIO: 'android.permission.RECORD_AUDIO'},
    RESULTS: {GRANTED: 'granted'},
  },
  TurboModuleRegistry: {
    getEnforcing: jest.fn(() => ({
      getCapabilities: jest.fn().mockResolvedValue({
        serviceAvailable: true,
        onDeviceAvailable: false,
        languagesQueryable: true,
        permissionGranted: true,
        apiLevel: 36,
        services: [],
      }),
      getSupportedLocales: jest.fn().mockResolvedValue([]),
      getDeviceLocales: jest.fn().mockResolvedValue([]),
      downloadLanguageModel: jest.fn().mockResolvedValue(true),
      startListening: jest.fn().mockResolvedValue(undefined),
      stopListening: jest.fn(),
      cancelListening: jest.fn(),
      cancelBargeIn: jest.fn(),
      cancelWake: jest.fn(),
    })),
  },
}));

jest.mock('react-native-native-speech-to-text', () => ({
  SpeechEvents: {
    ready: 'SpeechToText:onSpeechStart',
    volume: 'SpeechToText:onVolumeChanged',
    speechDetected: 'SpeechToText:onSpeechDetected',
    endOfSpeech: 'SpeechToText:onSpeechEnd',
    partialResult: 'SpeechToText:onPartialResult',
    finalResult: 'SpeechToText:onFinalResult',
    cancelled: 'SpeechToText:onSpeechCancelled',
    error: 'SpeechToText:onSpeechError',
  },
  onSpeechEvent: jest.fn(() => ({remove: jest.fn()})),
  SpeechToText: {
    getCapabilities: jest.fn(),
    getSupportedLocales: jest.fn(),
    getDeviceLocales: jest.fn(),
    downloadLanguageModel: jest.fn(),
    startListening: jest.fn(),
    stopListening: jest.fn(),
    cancelListening: jest.fn(),
    cancelBargeIn: jest.fn(),
    cancelWake: jest.fn(),
  },
}));

const permissions = PermissionsAndroid as unknown as {
  request: jest.Mock;
  RESULTS: {GRANTED: string};
};
const native = SpeechToText as unknown as Record<string, jest.Mock>;
type HookOptions = Parameters<typeof useSpeechToText>[0];
type HookResult = ReturnType<typeof useSpeechToText>;

let latest: HookResult | null = null;

function Harness({options}: {options: HookOptions}) {
  latest = useSpeechToText(options);
  return null;
}

function currentHook(): HookResult {
  if (!latest) {
    throw new Error('useSpeechToText has not rendered yet');
  }
  return latest;
}

async function mount(options: HookOptions = {}) {
  let renderer!: ReturnType<typeof TestRenderer.create>;
  await act(async () => {
    renderer = TestRenderer.create(<Harness options={options} />);
  });
  return renderer;
}

async function unmount(renderer: ReturnType<typeof TestRenderer.create>) {
  await act(async () => {
    renderer.unmount();
  });
}

describe('speech package coordination', () => {
  beforeEach(() => {
    latest = null;
    jest.clearAllMocks();
    permissions.request.mockResolvedValue(permissions.RESULTS.GRANTED);
    native.getCapabilities.mockResolvedValue({
      serviceAvailable: true,
      onDeviceAvailable: false,
      languagesQueryable: true,
      permissionGranted: true,
      apiLevel: 36,
      services: ['com.google.android.googlequicksearchbox'],
    });
    native.getDeviceLocales.mockResolvedValue([]);
    native.getSupportedLocales.mockResolvedValue([]);
    native.downloadLanguageModel.mockResolvedValue(true);
    native.startListening.mockResolvedValue(undefined);
  });

  test('stops playback before starting a normal listening session', async () => {
    const order: string[] = [];
    const beforeCapture = jest.fn(() => {
      order.push('beforeCapture');
    });
    native.startListening.mockImplementation(async () => {
      order.push('startListening');
    });
    const renderer = await mount({beforeCapture});

    await act(async () => {
      await currentHook().start({languageTag: 'en-IN'});
    });

    expect(beforeCapture).toHaveBeenCalledTimes(1);
    expect(order).toEqual(['beforeCapture', 'startListening']);
    expect(native.startListening).toHaveBeenCalledWith(
      expect.objectContaining({
        languageTag: 'en-IN',
        bargeIn: false,
        keepAlive: false,
      }),
    );

    await unmount(renderer);
  });

  test('leaves playback running for the barge-in monitor', async () => {
    const beforeCapture = jest.fn();
    const renderer = await mount({beforeCapture});

    await act(async () => {
      await currentHook().startMonitor({
        languageTag: 'en-IN',
        languageDetection: true,
      });
    });

    expect(beforeCapture).not.toHaveBeenCalled();
    expect(native.startListening).toHaveBeenCalledWith(
      expect.objectContaining({
        languageTag: 'en-IN',
        languageDetection: true,
        bargeIn: true,
      }),
    );

    await unmount(renderer);
  });

  test('stops playback for wake capture even when the callback throws', async () => {
    const beforeCapture = jest.fn(() => {
      throw new Error('stop failed');
    });
    native.startListening.mockResolvedValue(undefined);
    const renderer = await mount({beforeCapture});
    let result: 'started' | 'denied' | 'failed' | undefined;

    await act(async () => {
      result = await currentHook().startWake({languageTag: 'hi-IN'});
    });

    expect(beforeCapture).toHaveBeenCalledTimes(1);
    expect(result).toBe('started');
    expect(native.startListening).toHaveBeenCalledWith(
      expect.objectContaining({
        languageTag: 'hi-IN',
        bargeIn: false,
        keepAlive: true,
      }),
    );

    await unmount(renderer);
  });
});
