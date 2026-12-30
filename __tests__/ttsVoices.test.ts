import type {TtsVoice} from 'react-native-native-text-to-speech';
import {
  chooseVoice,
  languageVoiceKey,
  voicePreviewSample,
} from '../src/utils/ttsVoices';

function voice(
  overrides: Partial<TtsVoice> & {name: string; languageTag: string},
): TtsVoice {
  return {
    displayName: 'English (India)',
    quality: 'high',
    latency: 'normal',
    networkRequired: false,
    notInstalled: false,
    isDefault: false,
    ...overrides,
  };
}

const enDefault = voice({
  name: 'en-in-language',
  languageTag: 'en-IN',
  isDefault: true,
});
const enA = voice({name: 'en-in-x-ena-local', languageTag: 'en-IN'});
const enE = voice({name: 'en-in-x-ene-local', languageTag: 'en-IN'});
const hiDefault = voice({
  name: 'hi-in-language',
  languageTag: 'hi-IN',
  displayName: 'Hindi',
  isDefault: true,
});

describe('chooseVoice', () => {
  test('prefers the remembered voice when it is still installed', () => {
    expect(chooseVoice([enDefault, enA, enE], 'en-IN', enE.name)).toBe(enE);
  });

  test('falls back to the default when the remembered voice is gone', () => {
    expect(chooseVoice([enDefault, enA], 'en-IN', 'removed-voice')).toBe(
      enDefault,
    );
  });

  test('prefers the active locale default, then any default, then first', () => {
    expect(chooseVoice([enA, enDefault, hiDefault], 'en-IN')).toBe(enDefault);
    expect(chooseVoice([enA, hiDefault], 'en-IN')).toBe(hiDefault);
    expect(chooseVoice([enA, enE], 'en-IN')).toBe(enA);
    expect(chooseVoice([], 'en-IN')).toBeNull();
  });
});

describe('languageVoiceKey', () => {
  test('normalises case and surrounding whitespace', () => {
    expect(languageVoiceKey(' en-IN ')).toBe('en-in');
  });
});

describe('voicePreviewSample', () => {
  test('uses Hindi for Hindi voices and English otherwise', () => {
    expect(voicePreviewSample('hi-IN')).toContain('नमस्ते');
    expect(voicePreviewSample('en-IN')).toBe('Hello, I am your assistant.');
    expect(voicePreviewSample('')).toBe('Hello, I am your assistant.');
  });
});
