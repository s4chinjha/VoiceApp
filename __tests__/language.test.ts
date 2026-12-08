import {
  LANGUAGE_DETECTION_API,
  defaultLanguageMode,
  detectionAllowedLanguages,
  languageLabel,
  recognitionOptions,
  recognitionTag,
  resolveLanguageMode,
  supportsLanguageDetection,
  visibleLanguageOptions,
  voiceLanguageTag,
} from '../src/utils/language';

describe('supportsLanguageDetection', () => {
  it('needs Android 14', () => {
    expect(supportsLanguageDetection(LANGUAGE_DETECTION_API - 1)).toBe(false);
    expect(supportsLanguageDetection(LANGUAGE_DETECTION_API)).toBe(true);
    expect(supportsLanguageDetection(36)).toBe(true);
  });

  it('treats an unknown API level as unsupported', () => {
    expect(supportsLanguageDetection(undefined)).toBe(false);
  });
});

describe('defaultLanguageMode', () => {
  it('uses detection when it exists', () => {
    expect(defaultLanguageMode('hi-IN', true)).toBe('auto');
    expect(defaultLanguageMode('en-US', true)).toBe('auto');
  });

  it('follows the device language otherwise', () => {
    expect(defaultLanguageMode('hi-IN', false)).toBe('hi-IN');
    expect(defaultLanguageMode('en-GB', false)).toBe('en-IN');
    expect(defaultLanguageMode('ta-IN', false)).toBe('en-IN');
    expect(defaultLanguageMode('', false)).toBe('en-IN');
  });
});

describe('resolveLanguageMode', () => {
  it('assumes auto until capabilities are known', () => {
    expect(resolveLanguageMode(null, 'ta-IN', false, false)).toBe('auto');
  });

  it('uses the device language without detection', () => {
    expect(resolveLanguageMode(null, 'hi-IN', false, true)).toBe('hi-IN');
    expect(resolveLanguageMode(null, 'en-US', false, true)).toBe('en-IN');
  });

  it('keeps auto when detection exists', () => {
    expect(resolveLanguageMode(null, 'hi-IN', true, true)).toBe('auto');
    expect(resolveLanguageMode('auto', 'hi-IN', true, true)).toBe('auto');
  });

  it('drops auto when the device lacks detection', () => {
    expect(resolveLanguageMode('auto', 'hi-IN', false, true)).toBe('hi-IN');
    expect(resolveLanguageMode('auto', 'ta-IN', false, true)).toBe('en-IN');
  });

  it('keeps an explicit choice', () => {
    expect(resolveLanguageMode('hi-IN', 'en-IN', false, true)).toBe('hi-IN');
    expect(resolveLanguageMode('en-IN', 'hi-IN', true, true)).toBe('en-IN');
  });
});

describe('visibleLanguageOptions', () => {  it('hides Auto without detection', () => {
    const modes = visibleLanguageOptions(false).map(option => option.mode);
    expect(modes).toEqual(['en-IN', 'hi-IN']);
  });

  it('offers Auto with detection', () => {
    const modes = visibleLanguageOptions(true).map(option => option.mode);
    expect(modes).toEqual(['auto', 'en-IN', 'hi-IN']);
  });
});

describe('recognitionTag', () => {
  it('uses the explicit mode', () => {
    expect(recognitionTag('hi-IN', 'en-IN')).toBe('hi-IN');
    expect(recognitionTag('en-IN', 'hi-IN')).toBe('en-IN');
  });

  it('starts auto from the device language', () => {
    expect(recognitionTag('auto', 'hi-IN')).toBe('hi-IN');
    expect(recognitionTag('auto', 'hi')).toBe('hi-IN');
    expect(recognitionTag('auto', 'en-US')).toBe('en-IN');
    expect(recognitionTag('auto', 'fr-FR')).toBe('en-IN');
  });
});

describe('detectionAllowedLanguages', () => {
  it('offers both languages when the service list is unknown', () => {
    expect(detectionAllowedLanguages('auto', [])).toEqual(['hi-IN', 'en-IN']);
  });

  it('keeps only what the service reports', () => {
    expect(detectionAllowedLanguages('auto', ['en-US', 'hi-IN'])).toEqual([
      'hi-IN',
      'en-US',
    ]);
  });

  it('drops a language the service does not know', () => {
    expect(detectionAllowedLanguages('auto', ['en-US'])).toEqual(['en-US']);
    expect(detectionAllowedLanguages('auto', ['ta-IN'])).toEqual([]);
  });

  it('narrows to the chosen mode', () => {
    expect(detectionAllowedLanguages('hi-IN', [])).toEqual(['hi-IN']);
    expect(detectionAllowedLanguages('hi-IN', ['hi-IN', 'en-IN'])).toEqual([
      'hi-IN',
    ]);
  });
});

describe('recognitionOptions', () => {
  it('enables detection for auto on Android 14+', () => {
    expect(
      recognitionOptions('auto', 'hi-IN', ['hi-IN', 'en-IN'], 34),
    ).toEqual({
      languageTag: 'hi-IN',
      languageDetection: true,
      languageDetectionAllowedLanguages: ['hi-IN', 'en-IN'],
    });
  });

  it('does not enable detection below Android 14', () => {
    const options = recognitionOptions('auto', 'hi-IN', [], 33);
    expect(options.languageDetection).toBe(false);
    expect(options.languageTag).toBe('hi-IN');
  });

  it('never detects in a fixed mode', () => {
    const options = recognitionOptions('en-IN', 'hi-IN', [], 36);
    expect(options.languageDetection).toBe(false);
    expect(options.languageTag).toBe('en-IN');
  });
});

describe('voiceLanguageTag', () => {
  it('maps the base language to a TTS tag', () => {
    expect(voiceLanguageTag('hi')).toBe('hi-IN');
    expect(voiceLanguageTag('hi-IN')).toBe('hi-IN');
    expect(voiceLanguageTag('en-US')).toBe('en-IN');
    expect(voiceLanguageTag('')).toBe('');
    expect(voiceLanguageTag('ta-IN')).toBe('');
  });
});

describe('languageLabel', () => {
  it('names the two supported languages', () => {
    expect(languageLabel('hi-IN')).toBe('Hindi');
    expect(languageLabel('en-GB')).toBe('English');
    expect(languageLabel('ta-IN')).toBe('');
  });
});
