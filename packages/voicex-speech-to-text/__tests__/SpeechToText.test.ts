jest.mock('react-native', () => {
  const native = {
    getCapabilities: jest.fn(),
    getSupportedLocales: jest.fn(),
    getDeviceLocales: jest.fn(),
    downloadLanguageModel: jest.fn(),
    startListening: jest.fn(),
    stopListening: jest.fn(),
    cancelListening: jest.fn(),
    cancelBargeIn: jest.fn(),
    cancelWake: jest.fn(),
  };

  return {
    DeviceEventEmitter: {addListener: jest.fn()},
    TurboModuleRegistry: {getEnforcing: jest.fn(() => native)},
  };
});

import {DeviceEventEmitter, TurboModuleRegistry} from 'react-native';
import {SpeechEvents, SpeechToText, onSpeechEvent} from '../src';
import type {SpeechCapabilities} from '../src';

const native = (TurboModuleRegistry.getEnforcing as jest.Mock).mock.results[0]
  .value as Record<string, jest.Mock>;
const addListener = DeviceEventEmitter.addListener as jest.Mock;

describe('voicex-speech-to-text package facade', () => {
  beforeEach(() => {
    addListener.mockReset();
    Object.values(native).forEach(mock => mock.mockReset());
  });

  test('keeps the native event names unchanged', () => {
    expect(SpeechEvents).toEqual({
      ready: 'SpeechToText:onSpeechStart',
      speechDetected: 'SpeechToText:onSpeechDetected',
      endOfSpeech: 'SpeechToText:onSpeechEnd',
      partialResult: 'SpeechToText:onPartialResult',
      finalResult: 'SpeechToText:onFinalResult',
      cancelled: 'SpeechToText:onSpeechCancelled',
      error: 'SpeechToText:onSpeechError',
      volume: 'SpeechToText:onVolumeChanged',
    });
  });

  test('subscribes and returns the device event subscription', () => {
    const subscription = {remove: jest.fn()};
    const handler = jest.fn();
    addListener.mockReturnValue(subscription);

    expect(onSpeechEvent('SpeechToText:onFinalResult', handler)).toBe(
      subscription,
    );
    expect(addListener).toHaveBeenCalledWith(
      'SpeechToText:onFinalResult',
      handler,
    );
  });

  test('delegates every method to the TurboModule', async () => {
    const capabilities: SpeechCapabilities = {
      serviceAvailable: true,
      onDeviceAvailable: true,
      languagesQueryable: true,
      permissionGranted: true,
      apiLevel: 36,
      services: ['com.google.android.googlequicksearchbox'],
    };
    const options = {
      languageTag: 'hi-IN',
      partialResults: true,
      preferOffline: false,
      useOnDevice: false,
      continuous: true,
      languageDetection: true,
      languageDetectionAllowedLanguages: ['en-IN', 'hi-IN'],
      bargeIn: false,
      keepAlive: false,
    };
    native.getCapabilities.mockResolvedValue(capabilities);
    native.getSupportedLocales.mockResolvedValue([]);
    native.getDeviceLocales.mockResolvedValue([]);
    native.downloadLanguageModel.mockResolvedValue(true);
    native.startListening.mockResolvedValue(undefined);

    await expect(SpeechToText.getCapabilities()).resolves.toBe(capabilities);
    await expect(SpeechToText.getSupportedLocales()).resolves.toEqual([]);
    await expect(SpeechToText.getDeviceLocales()).resolves.toEqual([]);
    await expect(SpeechToText.downloadLanguageModel('hi-IN')).resolves.toBe(
      true,
    );
    await SpeechToText.startListening(options);
    SpeechToText.stopListening();
    SpeechToText.cancelListening();
    SpeechToText.cancelBargeIn();
    SpeechToText.cancelWake();

    expect(native.startListening).toHaveBeenCalledWith(options);
    expect(native.stopListening).toHaveBeenCalledTimes(1);
    expect(native.cancelListening).toHaveBeenCalledTimes(1);
    expect(native.cancelBargeIn).toHaveBeenCalledTimes(1);
    expect(native.cancelWake).toHaveBeenCalledTimes(1);
  });
});
