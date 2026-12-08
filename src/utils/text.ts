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
      window.lastIndexOf('। '),
      window.lastIndexOf('॥ '),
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

/**
 * Collects streamed reply text and returns it one sentence at a time, so the
 * phone can start speaking before the whole answer has arrived.
 *
 * A full stop only ends a sentence when it is followed by whitespace or by the
 * end of the stream. This keeps "3.5" in one piece. Hindi danda (`।`), double
 * danda (`॥`), question and exclamation marks end a sentence immediately.
 */
export type SentenceStream = {
  push(delta: string): string[];
  flush(): string[];
};

function isTerminator(character: string): boolean {
  return (
    character === '.' ||
    character === '!' ||
    character === '?' ||
    character === '।' ||
    character === '॥' ||
    character === '\n'
  );
}

export function createSentenceStream(): SentenceStream {
  let buffer = '';

  function takeSentences(final: boolean): string[] {
    const sentences: string[] = [];
    let start = 0;
    let index = 0;

    while (index < buffer.length) {
      const character = buffer[index];
      if (!isTerminator(character)) {
        index += 1;
        continue;
      }

      const next = buffer[index + 1];

      // A dot at the end of a chunk might be a decimal: "3." + "5". Wait for
      // the next chunk before deciding. A strong terminator is final.
      if (character === '.' && next === undefined && !final) {
        break;
      }

      // Do not split before the next character of "?!", "...", and so on.
      if (next !== undefined && isTerminator(next)) {
        index += 1;
        continue;
      }

      // "3.5" and "example.com" are not sentence ends.
      if (character === '.' && next !== undefined && !/\s/.test(next)) {
        index += 1;
        continue;
      }

      const sentence = buffer
        .slice(start, index + 1)
        .replace(/\s+/g, ' ')
        .trim();
      if (sentence) {
        sentences.push(sentence);
      }

      let nextStart = index + 1;
      while (nextStart < buffer.length && /\s/.test(buffer[nextStart])) {
        nextStart += 1;
      }
      start = nextStart;
      index = nextStart;
    }

    buffer = buffer.slice(start);
    return sentences;
  }

  return {
    push(delta) {
      buffer += delta;
      return takeSentences(false);
    },

    flush() {
      const sentences = takeSentences(true);
      const rest = buffer.replace(/\s+/g, ' ').trim();
      buffer = '';
      if (rest) {
        sentences.push(rest);
      }
      return sentences;
    },
  };
}
