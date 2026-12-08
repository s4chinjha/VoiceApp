/**
 * Minimal parser for server-sent events.
 *
 * The backend sends one `data:` line per event and separates events with a
 * blank line. The network can split that text anywhere, so parsing has to keep
 * an incomplete tail until the next chunk arrives.
 */
export type SseParser = {
  /** Returns the payloads of every event completed by this chunk. */
  push(chunk: string): string[];
  /** Returns the final event, if the stream ended without a blank line. */
  flush(): string[];
};

function dataLines(raw: string): string[] {
  const lines = raw.split('\n');
  const data: string[] = [];
  for (const line of lines) {
    // Comments, event names and ids are not used by this backend.
    if (!line.startsWith('data:')) {
      continue;
    }
    let value = line.slice('data:'.length);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    data.push(value);
  }
  return data;
}

export function createSseParser(): SseParser {
  let buffer = '';

  return {
    push(chunk) {
      buffer += chunk;
      // Normalise CRLF after appending, so a split "\r" + "\n" still works.
      buffer = buffer.replace(/\r\n/g, '\n');

      const events: string[] = [];
      let boundary = buffer.indexOf('\n\n');
      while (boundary >= 0) {
        const raw = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = dataLines(raw);
        if (data.length > 0) {
          events.push(data.join('\n'));
        }
        boundary = buffer.indexOf('\n\n');
      }
      return events;
    },

    flush() {
      if (!buffer) {
        return [];
      }
      const raw = buffer;
      buffer = '';
      const data = dataLines(raw);
      return data.length > 0 ? [data.join('\n')] : [];
    },
  };
}
