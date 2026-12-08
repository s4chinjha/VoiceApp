import {BACKEND_BASE_URL} from '../config';
import {createSseParser} from '../utils/sse';

const DEFAULT_TIMEOUT_MS = 30_000;
const TIMEOUT_MESSAGE = 'The assistant is taking too long to answer.';
const CANCELLED_MESSAGE = 'Cancelled.';
const NETWORK_MESSAGE =
  'Cannot reach the assistant. Check that the backend is running and the address is correct.';

export type ChatErrorCode =
  | 'cancelled'
  | 'timeout'
  | 'network'
  | 'server'
  | 'bad-response';

/**
 * Every failure the screen can show comes through this type, so the UI never
 * has to inspect a raw fetch or JSON error.
 */
export class ChatError extends Error {
  readonly code: ChatErrorCode;

  constructor(code: ChatErrorCode, message: string) {
    super(message);
    this.name = 'ChatError';
    this.code = code;
  }
}

type ChatOptions = {
  /** Abort from outside, used by Stop and later by interruption. */
  signal?: AbortSignal;
  timeoutMs?: number;
  /** BCP-47 tag of what the user spoke, e.g. "hi-IN". Optional. */
  language?: string;
};

type StreamChatOptions = ChatOptions & {
  /**
   * Called for every piece of text as it arrives. The full reply is returned
   * when the stream ends, but speech and the on-screen text can start earlier.
   */
  onDelta: (delta: string) => void;
};

/**
 * Sends one sentence to the backend and returns Gemini's reply.
 *
 * The request is aborted after `timeoutMs` so a stalled network or a model
 * timeout cannot leave the UI saying "Thinking" forever.
 */
export async function postChat(
  text: string,
  options: ChatOptions = {},
): Promise<string> {
  const {signal, timeoutMs = DEFAULT_TIMEOUT_MS, language} = options;

  if (signal?.aborted) {
    throw new ChatError('cancelled', CANCELLED_MESSAGE);
  }

  const controller = new AbortController();
  let timedOut = false;

  const abortFromCaller = () => controller.abort();
  signal?.addEventListener('abort', abortFromCaller, {once: true});
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    let response: Response;
    try {
      response = await fetch(`${BACKEND_BASE_URL}/chat`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(language ? {text, language} : {text}),
        signal: controller.signal,
      });
    } catch {
      if (timedOut) {
        throw new ChatError('timeout', TIMEOUT_MESSAGE);
      }
      if (controller.signal.aborted) {
        throw new ChatError('cancelled', CANCELLED_MESSAGE);
      }
      throw new ChatError('network', NETWORK_MESSAGE);
    }

    if (controller.signal.aborted) {
      throw new ChatError(
        timedOut ? 'timeout' : 'cancelled',
        timedOut ? TIMEOUT_MESSAGE : CANCELLED_MESSAGE,
      );
    }

    if (!response.ok) {
      const detail = await readServerError(response);
      throw new ChatError(
        'server',
        detail || `The assistant server returned HTTP ${response.status}.`,
      );
    }

    let body: unknown;
    try {
      body = await response.json();
    } catch {
      throw new ChatError(
        'bad-response',
        'The assistant sent a reply that could not be read.',
      );
    }

    const reply =
      typeof body === 'object' && body !== null && typeof (body as {reply?: unknown}).reply === 'string'
        ? (body as {reply: string}).reply.trim()
        : '';

    if (!reply) {
      throw new ChatError('bad-response', 'The assistant sent an empty reply.');
    }

    return reply;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abortFromCaller);
  }
}

/**
 * Streams the reply from `/chat/stream` and returns the complete text.
 *
 * React Native's fetch does not expose a streaming body, but its
 * XMLHttpRequest reports each network chunk through `onprogress` together
 * with the accumulated `responseText`. The parser handles chunks split in the
 * middle of an event.
 *
 * The timeout is an idle timeout: it is reset on every chunk, so a long answer
 * is not cut off, while a stalled connection still fails.
 */
export function streamChat(
  text: string,
  options: StreamChatOptions,
): Promise<string> {
  const {signal, timeoutMs = DEFAULT_TIMEOUT_MS, language, onDelta} = options;

  if (signal?.aborted) {
    return Promise.reject(new ChatError('cancelled', CANCELLED_MESSAGE));
  }

  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const parser = createSseParser();
    let seen = 0;
    let answer = '';
    let settled = false;
    let timedOut = false;
    let sawDone = false;
    let serverError = '';
    let timer: ReturnType<typeof setTimeout> | null = null;

    const cleanup = () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      signal?.removeEventListener('abort', abortFromCaller);
    };

    const fail = (error: ChatError) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(error);
    };

    const succeed = () => {
      if (settled) {
        return;
      }
      const reply = answer.trim();
      if (!reply) {
        fail(new ChatError('bad-response', 'The assistant sent an empty reply.'));
        return;
      }
      settled = true;
      cleanup();
      resolve(reply);
    };

    const handleEvent = (data: string) => {
      if (settled) {
        return;
      }
      if (data === '[DONE]') {
        sawDone = true;
        return;
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(data);
      } catch {
        fail(
          new ChatError(
            'bad-response',
            'The assistant sent a reply that could not be read.',
          ),
        );
        return;
      }

      if (typeof parsed !== 'object' || parsed === null) {
        return;
      }
      const event = parsed as {text?: unknown; error?: unknown};
      if (typeof event.error === 'string' && event.error.trim()) {
        serverError = event.error.trim();
        return;
      }
      if (typeof event.text === 'string' && event.text) {
        answer += event.text;
        onDelta(event.text);
      }
    };

    const consume = () => {
      if (settled) {
        return;
      }
      const fresh = xhr.responseText.slice(seen);
      seen = xhr.responseText.length;
      if (!fresh) {
        return;
      }
      for (const data of parser.push(fresh)) {
        handleEvent(data);
      }
    };

    const armTimeout = () => {
      if (timer) {
        clearTimeout(timer);
      }
      timer = setTimeout(() => {
        timedOut = true;
        xhr.abort();
      }, timeoutMs);
    };

    const abortFromCaller = () => xhr.abort();
    signal?.addEventListener('abort', abortFromCaller, {once: true});

    xhr.onprogress = () => {
      armTimeout();
      // A non-200 body is a JSON error, not a stream; `onload` reads it.
      if (xhr.status === 200) {
        consume();
      }
    };

    xhr.onload = () => {
      if (settled) {
        return;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        fail(new ChatError('server', xhrErrorMessage(xhr)));
        return;
      }

      consume();
      if (settled) {
        return;
      }
      for (const data of parser.flush()) {
        handleEvent(data);
      }
      if (settled) {
        return;
      }
      if (serverError) {
        fail(new ChatError('server', serverError));
        return;
      }
      if (!sawDone && !answer.trim()) {
        fail(new ChatError('bad-response', 'The assistant sent an empty reply.'));
        return;
      }
      succeed();
    };

    xhr.onerror = () => {
      if (timedOut) {
        fail(new ChatError('timeout', TIMEOUT_MESSAGE));
      } else if (signal?.aborted) {
        fail(new ChatError('cancelled', CANCELLED_MESSAGE));
      } else {
        fail(new ChatError('network', NETWORK_MESSAGE));
      }
    };

    xhr.onabort = () => {
      fail(
        timedOut
          ? new ChatError('timeout', TIMEOUT_MESSAGE)
          : new ChatError('cancelled', CANCELLED_MESSAGE),
      );
    };

    xhr.open('POST', `${BACKEND_BASE_URL}/chat/stream`);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.setRequestHeader('Accept', 'text/event-stream');
    armTimeout();
    xhr.send(JSON.stringify(language ? {text, language} : {text}));
  });
}

/** The backend answers errors as `{"error":"..."}`. Anything else is ignored. */
async function readServerError(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === 'object' &&
      body !== null &&
      typeof (body as {error?: unknown}).error === 'string'
    ) {
      return (body as {error: string}).error.trim();
    }
  } catch {
    // A non-JSON error body is not worth showing; the status code is enough.
  }
  return '';
}

/** The same shape as `readServerError`, for an XHR instead of a Response. */
function xhrErrorMessage(xhr: XMLHttpRequest): string {
  try {
    const body: unknown = JSON.parse(xhr.responseText);
    if (
      typeof body === 'object' &&
      body !== null &&
      typeof (body as {error?: unknown}).error === 'string'
    ) {
      const message = (body as {error: string}).error.trim();
      if (message) {
        return message;
      }
    }
  } catch {
    // A non-JSON error body is not worth showing; the status code is enough.
  }
  return `The assistant server returned HTTP ${xhr.status}.`;
}
