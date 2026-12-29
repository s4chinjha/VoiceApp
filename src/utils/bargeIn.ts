/**
 * Decides whether speech heard while the assistant is talking is the user
 * interrupting, or the recogniser hearing the app's own voice through the
 * speaker.
 *
 * The microphone stays open during playback so the user can cut in. That also
 * means the reply can come back through the recogniser, so a candidate is
 * treated as an echo when it mostly repeats words the reply already contains.
 * Two different unknown words are enough to interrupt; a single unknown word
 * is ignored because a misheard word from the reply looks the same. Short
 * commands such as "stop" are handled separately so they do not need a second
 * word.
 *
 * Only Latin and Devanagari letters are kept. The assistant only listens in
 * English and Hindi, and a deliberately small character set avoids relying on
 * Unicode regular-expression properties.
 */
const MIN_UNKNOWN_WORDS = 2;

const STOP_WORDS = new Set([
  'stop',
  'wait',
  'cancel',
  'no',
  'रुको',
  'रुक',
  'नहीं',
  'बंद',
]);

export type BargeInDecision = 'interrupt' | 'ignore';

export function words(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[।॥.,!?;:"'()[\]{}<>/\\|@#$%^&*+=~`_-]+/g, ' ')
    .replace(/[^a-z0-9\u0900-\u097f\s]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

export function isStopCommand(text: string): boolean {
  const tokens = words(text);
  return tokens.length > 0 && tokens.every(word => STOP_WORDS.has(word));
}

export function bargeInDecision(heard: string, reply: string): BargeInDecision {
  const heardWords = words(heard);
  if (heardWords.length === 0) {
    return 'ignore';
  }

  const replyWords = new Set(words(reply));
  const meaningful = heardWords.filter(word => word.length >= 3);
  const unknown = new Set(
    meaningful.filter(word => !replyWords.has(word)),
  );

  if (unknown.size >= MIN_UNKNOWN_WORDS) {
    return 'interrupt';
  }

  const shortCommand =
    heardWords.length <= 2 &&
    heardWords.some(word => STOP_WORDS.has(word)) &&
    !heardWords.some(
      word => STOP_WORDS.has(word) && replyWords.has(word),
    );

  return shortCommand ? 'interrupt' : 'ignore';
}
