/**
 * Joins final utterances into one message for the assistant.
 *
 * Continuous recognition can deliver several finals before the user pauses, so
 * they have to read as one sentence rather than as separate turns.
 */
export function appendUtterance(previous: string, next: string): string {
  const clean = next.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return previous;
  }
  return previous ? `${previous} ${clean}` : clean;
}

/**
 * Splits long text for Android TTS.
 *
 * TextToSpeech.getMaxSpeechInputLength() is 4000 characters; anything longer
 * is silently truncated by the engine. We split on sentence boundaries where
 * possible, then on spaces, and pass the chunks as separate utterances.
 */
export function splitForSpeech(text: string, limit: number): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) {
    return [];
  }
  if (clean.length <= limit) {
    return [clean];
  }

  const chunks: string[] = [];
  let rest = clean;

  while (rest.length > limit) {
    const window = rest.slice(0, limit);
    let cut = Math.max(
      window.lastIndexOf('. '),
      window.lastIndexOf('? '),
      window.lastIndexOf('! '),
      window.lastIndexOf('; '),
    );
    if (cut < limit * 0.5) {
      cut = window.lastIndexOf(' ');
    }
    if (cut < limit * 0.3) {
      cut = limit - 1;
    }
    chunks.push(rest.slice(0, cut + 1).trim());
    rest = rest.slice(cut + 1).trim();
  }

  if (rest) {
    chunks.push(rest);
  }
  return chunks;
}
