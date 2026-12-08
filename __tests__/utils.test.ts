import {splitForSpeech, appendUtterance} from '../src/utils/text';
import {decideSilenceAction} from '../src/utils/silence';
import {clamp, ratio, roundToStep} from '../src/utils/numbers';

describe('numbers', () => {
  it('clamps values into range', () => {
    expect(clamp(5, 0, 1)).toBe(1);
    expect(clamp(-5, 0, 1)).toBe(0);
    expect(clamp(0.5, 0, 1)).toBe(0.5);
  });

  it('snaps to the nearest step', () => {
    expect(roundToStep(1.04, 0.05)).toBe(1.05);
    expect(roundToStep(1.01, 0.05)).toBe(1);
  });

  it('computes safe ratios', () => {
    expect(ratio(50, 100)).toBe(0.5);
    expect(ratio(5, 0)).toBe(0);
    expect(ratio(200, 100)).toBe(1);
  });
});

describe('appendUtterance', () => {
  it('starts with the first final', () => {
    expect(appendUtterance('', ' hello ')).toBe('hello');
  });

  it('joins a second final with one space', () => {
    expect(appendUtterance('hello', 'there')).toBe('hello there');
  });

  it('collapses whitespace inside the new text', () => {
    expect(appendUtterance('', 'one   two\nthree')).toBe('one two three');
  });

  it('ignores an empty final', () => {
    expect(appendUtterance('hello', '   ')).toBe('hello');
  });
});

describe('decideSilenceAction', () => {
  it('waits when the recogniser is already finishing', () => {
    expect(decideSilenceAction('processing', '')).toBe('wait');
    expect(decideSilenceAction('processing', 'some words')).toBe('wait');
  });

  it('asks for a final when only a partial exists', () => {
    expect(decideSilenceAction('listening', 'hello')).toBe('finalise');
    expect(decideSilenceAction('speechDetected', 'hello')).toBe('finalise');
  });

  it('sends when nothing is open', () => {
    expect(decideSilenceAction('listening', '   ')).toBe('send');
    expect(decideSilenceAction('completed', 'hello')).toBe('send');
    expect(decideSilenceAction('idle', '')).toBe('send');
  });
});

describe('splitForSpeech', () => {
  it('returns nothing for blank text', () => {
    expect(splitForSpeech('   ', 100)).toEqual([]);
  });

  it('keeps short text in one chunk', () => {
    expect(splitForSpeech('Hello there.', 100)).toEqual(['Hello there.']);
  });

  it('splits long text on sentence boundaries', () => {
    const text = `${'a'.repeat(60)}. ${'b'.repeat(60)}.`;
    const chunks = splitForSpeech(text, 70);
    expect(chunks.length).toBe(2);
    expect(chunks[0].endsWith('.')).toBe(true);
    expect(chunks.join(' ').replace(/\s+/g, ' ')).toBe(text.replace(/\s+/g, ' '));
  });

  it('never returns a chunk longer than the limit', () => {
    const chunks = splitForSpeech('word '.repeat(200), 40);
    chunks.forEach(chunk => expect(chunk.length).toBeLessThanOrEqual(40));
  });
});
