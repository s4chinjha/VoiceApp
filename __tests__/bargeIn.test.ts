import {bargeInDecision, isStopCommand, words} from '../src/utils/bargeIn';

describe('words', () => {
  it('lowercases and splits on punctuation', () => {
    expect(words('Hi, there! 3.5?')).toEqual(['hi', 'there', '3', '5']);
  });

  it('keeps Devanagari and drops the danda', () => {
    expect(words('नमस्ते। रुको, ठीक है।')).toEqual([
      'नमस्ते',
      'रुको',
      'ठीक',
      'है',
    ]);
  });
});

describe('bargeInDecision', () => {
  const reply =
    'Jupiter is the largest planet. It has many moons and a Great Red Spot.';

  it('ignores the reply being heard back word for word', () => {
    expect(bargeInDecision(reply, reply)).toBe('ignore');
  });

  it('ignores a partial echo of the reply', () => {
    expect(bargeInDecision('Jupiter is the largest', reply)).toBe('ignore');
  });

  it('ignores an echo with different punctuation and case', () => {
    expect(bargeInDecision('JUPITER, IS THE LARGEST PLANET!', reply)).toBe(
      'ignore',
    );
  });

  it('interrupts when the user asks something new', () => {
    expect(bargeInDecision('What is the capital of France?', reply)).toBe(
      'interrupt',
    );
  });

  it('interrupts when only two words are new', () => {
    expect(bargeInDecision('Tell me about black holes', reply)).toBe(
      'interrupt',
    );
  });

  it('ignores a single unfamiliar word that could be a misheard echo', () => {
    expect(bargeInDecision('jupitar', reply)).toBe('ignore');
  });

  it('interrupts on a short stop command', () => {
    expect(bargeInDecision('stop', reply)).toBe('interrupt');
  });

  it('interrupts on the Hindi stop word, with or without a danda', () => {
    expect(bargeInDecision('रुको', reply)).toBe('interrupt');
    expect(bargeInDecision('रुको।', reply)).toBe('interrupt');
  });

  it('ignores a stop command when the reply itself contains it', () => {
    expect(bargeInDecision('stop', 'I will not stop talking.')).toBe('ignore');
  });

  it('ignores an empty result', () => {
    expect(bargeInDecision('   ', reply)).toBe('ignore');
    expect(bargeInDecision('?!।', reply)).toBe('ignore');
  });

  it('does not treat a decimal as two unknown words', () => {
    expect(bargeInDecision('3.5', 'Pi is about 3.5.')).toBe('ignore');
  });

  it('ignores a Hindi echo of the reply', () => {
    const hindi = 'नमस्ते दोस्त। मैं आपकी मदद कर सकता हूँ।';
    expect(bargeInDecision('नमस्ते दोस्त', hindi)).toBe('ignore');
    expect(bargeInDecision('नमस्ते दोस्त।', hindi)).toBe('ignore');
  });

  it('interrupts a new Hindi question', () => {
    const hindi = 'नमस्ते दोस्त। मैं आपकी मदद कर सकता हूँ।';
    expect(bargeInDecision('दिल्ली की राजधानी क्या है', hindi)).toBe(
      'interrupt',
    );
  });
});

describe('isStopCommand', () => {
  it('recognises a bare stop command', () => {
    expect(isStopCommand('Stop!')).toBe(true);
    expect(isStopCommand('no, stop')).toBe(true);
    expect(isStopCommand('रुको।')).toBe(true);
  });

  it('does not treat a question as a stop command', () => {
    expect(isStopCommand('stop the music and tell me the time')).toBe(false);
    expect(isStopCommand('what is the weather')).toBe(false);
    expect(isStopCommand('')).toBe(false);
  });
});
