import {createSseParser} from '../src/utils/sse';

describe('createSseParser', () => {
  it('reassembles an event split across network chunks', () => {
    const parser = createSseParser();

    expect(parser.push('data: {"text":"Hel')).toEqual([]);
    expect(parser.push('lo"}\n\n')).toEqual(['{"text":"Hello"}']);
  });

  it('returns every complete event in one chunk', () => {
    const parser = createSseParser();

    expect(parser.push('data: one\n\ndata: two\n\n')).toEqual(['one', 'two']);
  });

  it('ignores comments and handles CRLF line endings', () => {
    const parser = createSseParser();

    expect(parser.push(': stream\r\n\r\ndata: hello\r\n\r\n')).toEqual(['hello']);
  });

  it('joins multiple data lines in one event', () => {
    const parser = createSseParser();

    expect(parser.push('data: one\ndata: two\n\n')).toEqual(['one\ntwo']);
  });

  it('keeps an incomplete event for flush', () => {
    const parser = createSseParser();
    parser.push('data: [DONE]');

    expect(parser.flush()).toEqual(['[DONE]']);
    expect(parser.flush()).toEqual([]);
  });
});
