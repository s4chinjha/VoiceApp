import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';

jest.mock('react-native-native-text-to-speech', () => ({
  TextToSpeech: {
    initialize: jest.fn(),
    getEngines: jest.fn(),
    getLanguages: jest.fn(),
    getVoices: jest.fn(),
    setLanguage: jest.fn(),
    setVoice: jest.fn(),
    speak: jest.fn(),
    stop: jest.fn(),
    setSpeechRate: jest.fn(),
    setPitch: jest.fn(),
    previewVoice: jest.fn(),
    restoreDefaults: jest.fn(),
  },
  TtsEvents: {
    initialized: 'TextToSpeech:onTtsInitialized',
    started: 'TextToSpeech:onSpeechStarted',
    progress: 'TextToSpeech:onSpeechProgress',
    completed: 'TextToSpeech:onSpeechCompleted',
    stopped: 'TextToSpeech:onSpeechStopped',
    error: 'TextToSpeech:onTtsError',
    previewFinished: 'TextToSpeech:onPreviewFinished',
  },
  onTtsEvent: jest.fn(() => ({remove: jest.fn()})),
}));

import {TextToSpeech} from 'react-native-native-text-to-speech';
import {useTextToSpeech} from '../src/hooks/useTextToSpeech';

const native = TextToSpeech as unknown as Record<string, jest.Mock>;

const enDefault = {
  name: 'en-in-language',
  languageTag: 'en-IN',
  displayName: 'English (India)',
  quality: 'high',
  latency: 'normal',
  networkRequired: false,
  notInstalled: false,
  isDefault: true,
};
const enAlt = {
  ...enDefault,
  name: 'en-in-x-ene-local',
  isDefault: false,
};
const hiDefault = {
  name: 'hi-in-language',
  languageTag: 'hi-IN',
  displayName: 'Hindi',
  quality: 'high',
  latency: 'normal',
  networkRequired: false,
  notInstalled: false,
  isDefault: true,
};
const hiAlt = {
  ...hiDefault,
  name: 'hi-in-x-hie-local',
  isDefault: false,
};
const allVoices = [enDefault, enAlt, hiDefault, hiAlt];

let latest: ReturnType<typeof useTextToSpeech> | null = null;

function Harness() {
  latest = useTextToSpeech();
  return null;
}

function current(): ReturnType<typeof useTextToSpeech> {
  if (!latest) {
    throw new Error('useTextToSpeech has not rendered yet');
  }
  return latest;
}

async function mount() {
  let renderer!: ReturnType<typeof TestRenderer.create>;
  await act(async () => {
    renderer = TestRenderer.create(<Harness />);
  });
  await act(async () => {});
  return renderer;
}

describe('assistant voice memory', () => {
  beforeEach(() => {
    latest = null;
    jest.clearAllMocks();
    native.initialize.mockResolvedValue({
      success: true,
      engineName: 'com.google.android.tts',
      defaultLanguageTag: 'en-IN',
      defaultVoiceName: enDefault.name,
      rate: 1,
      pitch: 1,
    });
    native.getEngines.mockResolvedValue([]);
    native.getLanguages.mockResolvedValue([
      {tag: 'en-IN', displayName: 'English (India)', voiceCount: 2, missingData: false},
      {tag: 'hi-IN', displayName: 'Hindi', voiceCount: 2, missingData: false},
    ]);
    native.getVoices.mockImplementation(async (tag: string) =>
      tag === 'hi-IN' ? [hiDefault, hiAlt] : [enDefault, enAlt],
    );
    native.setLanguage.mockImplementation(async (tag: string) => ({
      success: true,
      code: 'available',
      languageTag: tag,
      voiceName: tag === 'hi-IN' ? hiDefault.name : enDefault.name,
    }));
    native.setVoice.mockImplementation(async (name: string) => {
      const found = allVoices.find(voice => voice.name === name);
      return found
        ? {success: true, voiceName: found.name, languageTag: found.languageTag}
        : {success: false, voiceName: '', languageTag: ''};
    });
  });

  test('remembers a chosen voice per language and re-applies it', async () => {
    const renderer = await mount();
    expect(current().languageTag).toBe('en-IN');
    expect(current().voiceName).toBe(enDefault.name);

    await act(async () => {
      await current().selectVoice(enAlt.name);
    });
    expect(current().voiceName).toBe(enAlt.name);

    await act(async () => {
      await current().prepareLanguage('hi-IN');
    });
    expect(current().languageTag).toBe('hi-IN');
    expect(current().voiceName).toBe(hiDefault.name);

    await act(async () => {
      await current().selectVoice(hiAlt.name);
    });
    expect(current().voiceName).toBe(hiAlt.name);

    await act(async () => {
      await current().prepareLanguage('en-IN');
    });
    expect(current().languageTag).toBe('en-IN');
    expect(current().voiceName).toBe(enAlt.name);

    await act(async () => {
      await current().prepareLanguage('hi-IN');
    });
    expect(current().voiceName).toBe(hiAlt.name);

    native.setVoice.mockClear();
    await act(async () => {
      await current().prepareLanguage('hi-IN');
    });
    expect(native.setVoice).toHaveBeenCalledWith(hiAlt.name);

    await act(async () => {
      renderer.unmount();
    });
  });

  test('restoring defaults forgets the remembered voice', async () => {
    const renderer = await mount();

    await act(async () => {
      await current().selectVoice(enAlt.name);
    });
    native.restoreDefaults.mockResolvedValue({
      languageTag: 'en-IN',
      voiceName: enDefault.name,
      rate: 1,
      pitch: 1,
    });

    await act(async () => {
      await current().restoreDefaults();
    });
    expect(current().voiceName).toBe(enDefault.name);

    await act(async () => {
      renderer.unmount();
    });
  });
});
