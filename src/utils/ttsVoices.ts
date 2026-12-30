import type {TtsVoice} from 'react-native-native-text-to-speech';

export function languageVoiceKey(tag: string): string {
  return tag.trim().toLowerCase();
}

/**
 * Chooses the voice to apply for a language. A voice the user picked for that
 * language wins while it is still installed; otherwise the engine's default
 * for the locale is used, then any default, then the first reported voice.
 */
export function chooseVoice(
  voices: ReadonlyArray<TtsVoice>,
  activeTag: string,
  rememberedName?: string | null,
): TtsVoice | null {
  if (voices.length === 0) {
    return null;
  }
  if (rememberedName) {
    const remembered = voices.find(voice => voice.name === rememberedName);
    if (remembered) {
      return remembered;
    }
  }
  const key = languageVoiceKey(activeTag);
  return (
    voices.find(
      voice => voice.isDefault && languageVoiceKey(voice.languageTag) === key,
    ) ??
    voices.find(voice => voice.isDefault) ??
    voices[0]
  );
}

export function voicePreviewSample(tag: string): string {
  return languageVoiceKey(tag).split('-')[0] === 'hi'
    ? 'नमस्ते, मैं आपका सहायक हूँ।'
    : 'Hello, I am your assistant.';
}
