/**
 * In-app wake-word matching.
 *
 * The wake word is the whole Latin word "Jarvis" at the start of an utterance,
 * optionally after a short greeting such as "hey". The recogniser may add
 * punctuation, so surrounding punctuation is ignored. Any words after it are
 * returned as the question, letting "Jarvis, what is ..." work in one breath.
 */
export const WAKE_WORD = 'Jarvis';

export type WakeDetection = {
  detected: boolean;
  question: string;
};

const LEADING_NOISE = /^[\s"'([{*-]+/;
const GREETING = /^(?:hey|ok|okay)(?![A-Za-z0-9'])/i;
const WAKE = /^jarvis(?![A-Za-z0-9'])/i;
const TRAILING_PREFIX_PUNCTUATION = /^[\s,.;:!?।\-–—]+/;

export function detectWakeWord(text: string): WakeDetection {
  const trimmed = text.trim();
  if (!trimmed) {
    return {detected: false, question: ''};
  }

  let rest = trimmed.replace(LEADING_NOISE, '');
  while (GREETING.test(rest)) {
    rest = rest.replace(GREETING, '').replace(LEADING_NOISE, '');
  }

  if (!WAKE.test(rest)) {
    return {detected: false, question: ''};
  }

  const question = rest
    .slice(WAKE_WORD.length)
    .replace(TRAILING_PREFIX_PUNCTUATION, '')
    .trim();
  return {detected: true, question};
}
