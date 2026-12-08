import {BACKEND_BASE_URL} from '../src/config';
import {postChat} from '../src/api/chat';

const realFetch = globalThis.fetch;
const fetchMock = jest.fn();

function replyResponse(body: unknown): Response {
  return {
    ok: true,
    status: 200,
    json: async () => body,
  } as unknown as Response;
}

function errorResponse(status: number, body: unknown): Response {
  return {
    ok: false,
    status,
    json: async () => body,
  } as unknown as Response;
}

function abortableFetch(_url: string, init?: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => {
    const signal = init?.signal;
    if (!signal) {
      return;
    }
    const fail = () => {
      const error = new Error('Aborted');
      error.name = 'AbortError';
      reject(error);
    };
    if (signal.aborted) {
      fail();
      return;
    }
    signal.addEventListener('abort', fail, {once: true});
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

describe('postChat', () => {
  it('posts the text and returns the reply', async () => {
    fetchMock.mockResolvedValue(replyResponse({reply: '  Hello there.  '}));

    await expect(postChat('hi')).resolves.toBe('Hello there.');

    expect(fetchMock).toHaveBeenCalledWith(
      `${BACKEND_BASE_URL}/chat`,
      expect.objectContaining({
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({text: 'hi'}),
      }),
    );
  });

  it('sends the language tag when one is given', async () => {
    fetchMock.mockResolvedValue(replyResponse({reply: 'ठीक है।'}));

    await postChat('नमस्ते', {language: 'hi-IN'});

    expect(fetchMock).toHaveBeenCalledWith(
      `${BACKEND_BASE_URL}/chat`,
      expect.objectContaining({
        body: JSON.stringify({text: 'नमस्ते', language: 'hi-IN'}),
      }),
    );
  });

  it('omits the language field when it is unknown', async () => {
    fetchMock.mockResolvedValue(replyResponse({reply: 'ok'}));

    await postChat('hi');

    expect(fetchMock).toHaveBeenCalledWith(
      `${BACKEND_BASE_URL}/chat`,
      expect.objectContaining({
        body: JSON.stringify({text: 'hi'}),
      }),
    );
  });

  it('uses the server error message', async () => {    fetchMock.mockResolvedValue(
      errorResponse(502, {error: 'the model could not produce a reply'}),
    );

    await expect(postChat('hi')).rejects.toMatchObject({
      code: 'server',
      message: 'the model could not produce a reply',
    });
  });

  it('reports an unreachable backend as a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    await expect(postChat('hi')).rejects.toMatchObject({code: 'network'});
  });

  it('rejects a reply that is not JSON', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    } as unknown as Response);

    await expect(postChat('hi')).rejects.toMatchObject({code: 'bad-response'});
  });

  it('rejects an empty reply', async () => {
    fetchMock.mockResolvedValue(replyResponse({reply: '   '}));

    await expect(postChat('hi')).rejects.toMatchObject({code: 'bad-response'});
  });

  it('does not call fetch when already aborted', async () => {
    const controller = new AbortController();
    controller.abort();

    await expect(postChat('hi', {signal: controller.signal})).rejects.toMatchObject({
      code: 'cancelled',
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('aborts the request when the caller cancels', async () => {
    fetchMock.mockImplementation(abortableFetch);
    const controller = new AbortController();

    const pending = postChat('hi', {signal: controller.signal});
    controller.abort();

    await expect(pending).rejects.toMatchObject({code: 'cancelled'});
  });

  it('gives up after the timeout', async () => {
    jest.useFakeTimers();
    fetchMock.mockImplementation(abortableFetch);

    const pending = postChat('hi', {timeoutMs: 50});
    jest.advanceTimersByTime(50);

    await expect(pending).rejects.toMatchObject({code: 'timeout'});
    jest.useRealTimers();
  });
});
