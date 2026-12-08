import {BACKEND_BASE_URL} from '../config';

const DEFAULT_TIMEOUT_MS = 30_000;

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
    throw new ChatError('cancelled', 'Cancelled.');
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
        throw new ChatError('timeout', 'The assistant is taking too long to answer.');
      }
      if (controller.signal.aborted) {
        throw new ChatError('cancelled', 'Cancelled.');
      }
      throw new ChatError(
        'network',
        'Cannot reach the assistant. Check that the backend is running and the address is correct.',
      );
    }

    if (controller.signal.aborted) {
      throw new ChatError(
        timedOut ? 'timeout' : 'cancelled',
        timedOut ? 'The assistant is taking too long to answer.' : 'Cancelled.',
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
