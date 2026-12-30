jest.mock('react-native', () => {
  const native = {
    initialize: jest.fn(),
    getEngines: jest.fn(),
    getLanguages: jest.fn(),
    getVoices: jest.fn(),
    setLanguage: jest.fn(),
    setVoice: jest.fn(),
    setSpeechRate: jest.fn(),
    setPitch: jest.fn(),
    speak: jest.fn(),
    previewVoice: jest.fn(),
    stop: jest.fn(),
    restoreDefaults: jest.fn(),
    shutdown: jest.fn(),
  };

  return {
    DeviceEventEmitter: {addListener: jest.fn()},
    TurboModuleRegistry: {getEnforcing: jest.fn(() => native)},
  };
});

import {DeviceEventEmitter, TurboModuleRegistry} from 'react-native';
import {TextToSpeech, TtsEvents, onTtsEvent} from '../src';
import type {TtsInitResult, TtsSettings} from '../src';

const native = (TurboModuleRegistry.getEnforcing as jest.Mock).mock.results[0]
  .value as Record<string, jest.Mock>;
const addListener = DeviceEventEmitter.addListener as jest.Mock;

describe('voicex-text-to-speech package facade', () => {
  beforeEach(() => {
    addListener.mockReset();
    Object.values(native).forEach(mock => mock.mockReset());
  });

  test('keeps the native event names unchanged', () => {
    expect(TtsEvents).toEqual({
      initialized: 'TextToSpeech:onTtsInitialized',
      started: 'TextToSpeech:onSpeechStarted',
      progress: 'TextToSpeech:onSpeechProgress',
      completed: 'TextToSpeech:onSpeechCompleted',
      stopped: 'TextToSpeech:onSpeechStopped',
      error: 'TextToSpeech:onTtsError',
      previewFinished: 'TextToSpeech:onPreviewFinished',
    });
  });

  test('subscribes and returns the device event subscription', () => {
    const subscription = {remove: jest.fn()};
    const handler = jest.fn();
    addListener.mockReturnValue(subscription);

    expect(onTtsEvent('TextToSpeech:onSpeechCompleted', handler)).toBe(
      subscription,
    );
    expect(addListener).toHaveBeenCalledWith(
      'TextToSpeech:onSpeechCompleted',
      handler,
    );
  });

  test('delegates every method to the TurboModule with original defaults', async () => {
    const initResult: TtsInitResult = {
      success: true,
      engineName: 'com.google.android.tts',
      defaultLanguageTag: 'en-IN',
      defaultVoiceName: 'en-in-x-ene-local',
      rate: 1,
      pitch: 1,
    };
    const settings: TtsSettings = {
      languageTag: 'en-IN',
      voiceName: 'en-in-x-ene-local',
      rate: 1,
      pitch: 1,
    };
    native.initialize.mockResolvedValue(initResult);
    native.getEngines.mockResolvedValue([]);
    native.getLanguages.mockResolvedValue([]);
    native.getVoices.mockResolvedValue([]);
    native.setLanguage.mockResolvedValue({
      success: true,
      code: 'available',
      languageTag: 'hi-IN',
      voiceName: 'hi-in-x-hie-local',
    });
    native.setVoice.mockResolvedValue({
      success: true,
      voiceName: 'en-in-x-ene-local',
      languageTag: 'en-IN',
    });
    native.speak.mockResolvedValue(undefined);
    native.previewVoice.mockResolvedValue(undefined);
    native.restoreDefaults.mockResolvedValue(settings);

    await expect(TextToSpeech.initialize()).resolves.toBe(initResult);
    await expect(TextToSpeech.getEngines()).resolves.toEqual([]);
    await expect(TextToSpeech.getLanguages()).resolves.toEqual([]);
    await expect(TextToSpeech.getVoices()).resolves.toEqual([]);
    await expect(TextToSpeech.setLanguage('hi-IN')).resolves.toEqual({
      success: true,
      code: 'available',
      languageTag: 'hi-IN',
      voiceName: 'hi-in-x-hie-local',
    });
    await expect(TextToSpeech.setVoice('en-in-x-ene-local')).resolves.toEqual({
      success: true,
      voiceName: 'en-in-x-ene-local',
      languageTag: 'en-IN',
    });
    TextToSpeech.setSpeechRate(0.8);
    TextToSpeech.setPitch(1.1);
    await TextToSpeech.speak('Hello');
    await TextToSpeech.previewVoice('en-in-x-ene-local', 'Hello');
    TextToSpeech.stop();
    await expect(TextToSpeech.restoreDefaults()).resolves.toBe(settings);
    TextToSpeech.shutdown();

    expect(native.initialize).toHaveBeenCalledWith('');
    expect(native.getEngines).toHaveBeenCalledTimes(1);
    expect(native.getLanguages).toHaveBeenCalledTimes(1);
    expect(native.getVoices).toHaveBeenCalledWith('');
    expect(native.setLanguage).toHaveBeenCalledWith('hi-IN');
    expect(native.setVoice).toHaveBeenCalledWith('en-in-x-ene-local');
    expect(native.setSpeechRate).toHaveBeenCalledWith(0.8);
    expect(native.setPitch).toHaveBeenCalledWith(1.1);
    expect(native.speak).toHaveBeenCalledWith('Hello', false);
    expect(native.previewVoice).toHaveBeenCalledWith(
      'en-in-x-ene-local',
      'Hello',
    );
    expect(native.stop).toHaveBeenCalledTimes(1);
    expect(native.restoreDefaults).toHaveBeenCalledTimes(1);
    expect(native.shutdown).toHaveBeenCalledTimes(1);
  });
});
