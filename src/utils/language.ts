/**
 * Language choice for a conversation.
 *
 * `auto` is only offered on Android 14+, where the recogniser can report the
 * spoken language itself. Below that the user picks English or Hindi and the
 * same tag is used for recognition and for the spoken reply.
 */
export type LanguageMode = 'auto' | 'en-IN' | 'hi-IN';

export type LanguageOption = {
  mode: LanguageMode;
  label: string;
  /** Shown in the picker; empty for automatic detection. */
  detail: string;
};

export const LANGUAGE_OPTIONS: ReadonlyArray<LanguageOption> = [
  {mode: 'auto', label: 'Auto', detail: 'Hindi and English'},
  {mode: 'en-IN', label: 'English', detail: 'en-IN'},
  {mode: 'hi-IN', label: 'हिन्दी', detail: 'hi-IN'},
];

/** Android 14 exposes SpeechRecognizer.DETECTED_LANGUAGE. */
export const LANGUAGE_DETECTION_API = 34;

function baseLanguage(tag: string): string {
  return tag.trim().toLowerCase().split(/[-_]/)[0] ?? '';
}

/** The two languages detection is allowed to choose between. */
const DETECTION_LANGUAGES = ['hi-IN', 'en-IN'] as const;

export function supportsLanguageDetection(apiLevel: number | undefined): boolean {
  return typeof apiLevel === 'number' && apiLevel >= LANGUAGE_DETECTION_API;
}

/**
 * Below Android 14 the user has to choose. Start from the device language when
 * it is one of the two the app supports, otherwise English.
 */
export function defaultLanguageMode(
  deviceLanguageTag: string,
  detectionSupported: boolean,
): LanguageMode {
  if (detectionSupported) {
    return 'auto';
  }
  return baseLanguage(deviceLanguageTag) === 'hi' ? 'hi-IN' : 'en-IN';
}

/**
 * Resolves the mode actually in use.
 *
 * `requested` is null until the user picks something. Before capabilities are
 * known, `auto` is assumed so the picker does not flash on Android 14+; if the
 * device turns out to lack detection, `auto` falls back to its own language.
 */
export function resolveLanguageMode(
  requested: LanguageMode | null,
  deviceLanguageTag: string,
  detectionSupported: boolean,
  capabilitiesKnown: boolean,
): LanguageMode {
  if (capabilitiesKnown && requested === 'auto' && !detectionSupported) {
    return defaultLanguageMode(deviceLanguageTag, false);
  }
  if (requested) {
    return requested;
  }
  if (!capabilitiesKnown) {
    return 'auto';
  }
  return defaultLanguageMode(deviceLanguageTag, detectionSupported);
}

/** The options the screen shows: `Auto` only where detection exists. */
export function visibleLanguageOptions(
  detectionSupported: boolean,
): ReadonlyArray<LanguageOption> {
  return detectionSupported
    ? LANGUAGE_OPTIONS
    : LANGUAGE_OPTIONS.filter(option => option.mode !== 'auto');
}

/**
 * The tag sent as the recogniser's starting language. `auto` starts from the
 * device language so the first words are recognised while detection settles.
 */
export function recognitionTag(
  mode: LanguageMode,
  deviceLanguageTag: string,
): string {
  if (mode !== 'auto') {
    return mode;
  }
  return baseLanguage(deviceLanguageTag) === 'hi' ? 'hi-IN' : 'en-IN';
}

/**
 * Detection is restricted to tags the service actually reports, so a service
 * without Hindi still starts instead of failing on an unsupported extra.
 * An empty list means "no restriction".
 */
export function detectionAllowedLanguages(
  mode: LanguageMode,
  supportedTags: ReadonlyArray<string>,
): string[] {
  const wanted = mode === 'auto' ? [...DETECTION_LANGUAGES] : [mode];

  if (supportedTags.length === 0) {
    return wanted;
  }

  const matches = wanted.flatMap(tag => {
    const exact = supportedTags.find(
      supported => supported.toLowerCase() === tag.toLowerCase(),
    );
    if (exact) {
      return [exact];
    }
    const sameBase = supportedTags.find(
      supported => baseLanguage(supported) === baseLanguage(tag),
    );
    return sameBase ? [sameBase] : [];
  });

  // Deduplicate while keeping the first match for each language.
  return [...new Set(matches)];
}

/**
 * Everything the native module needs for one listening session. Pure so the
 * choice can be tested without a device.
 */
export type RecognitionOptions = {
  languageTag: string;
  languageDetection: boolean;
  languageDetectionAllowedLanguages: string[];
};

export function recognitionOptions(
  mode: LanguageMode,
  deviceLanguageTag: string,
  supportedTags: ReadonlyArray<string>,
  apiLevel: number | undefined,
): RecognitionOptions {
  return {
    languageTag: recognitionTag(mode, deviceLanguageTag),
    languageDetection: mode === 'auto' && supportsLanguageDetection(apiLevel),
    languageDetectionAllowedLanguages: detectionAllowedLanguages(mode, supportedTags),
  };
}

/** Human name for the small status line under the picker. */
export function languageLabel(tag: string): string {
  switch (baseLanguage(tag)) {
    case 'hi':
      return 'Hindi';
    case 'en':
      return 'English';
    default:
      return '';
  }
}

/**
 * Tag used to pick a TTS voice for the reply. Unknown languages return an empty
 * string so the current voice is kept.
 */
export function voiceLanguageTag(tag: string): string {
  switch (baseLanguage(tag)) {
    case 'hi':
      return 'hi-IN';
    case 'en':
      return 'en-IN';
    default:
      return '';
  }
}
