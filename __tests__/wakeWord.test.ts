import {WAKE_WORD, detectWakeWord} from '../src/utils/wakeWord';

describe('detectWakeWord', () => {
  it('uses Siri as the wake word', () => {
    expect(WAKE_WORD).toBe('Siri');
  });

  it('detects the standalone wake word', () => {
    expect(detectWakeWord('Siri')).toEqual({detected: true, question: ''});
  });

  it('ignores case and punctuation around the wake word', () => {
    expect(detectWakeWord('  siri!  ')).toEqual({detected: true, question: ''});
    expect(detectWakeWord('SIRI?')).toEqual({detected: true, question: ''});
  });

  it('returns words after the wake word as the question', () => {
    expect(detectWakeWord('Siri, what is the capital of France?')).toEqual({
      detected: true,
      question: 'what is the capital of France?',
    });
  });

  it('keeps internal punctuation in the question', () => {
    expect(detectWakeWord('Siri what is 2 + 2?')).toEqual({
      detected: true,
      question: 'what is 2 + 2?',
    });
  });

  it('allows a short greeting before the wake word', () => {
    expect(detectWakeWord('Hey Siri, what time is it?')).toEqual({
      detected: true,
      question: 'what time is it?',
    });
  });

  it('does not match a longer word containing siri', () => {
    expect(detectWakeWord('Sirius is not the wake word')).toEqual({
      detected: false,
      question: '',
    });
    expect(detectWakeWord("Siri's voice")).toEqual({
      detected: false,
      question: '',
    });
  });

  it('does not wake when Siri is mentioned later in a sentence', () => {
    expect(detectWakeWord('who is Siri')).toEqual({
      detected: false,
      question: '',
    });
  });

  it('does not match the previous wake word', () => {
    expect(detectWakeWord('Jarvis')).toEqual({detected: false, question: ''});
    expect(detectWakeWord('Hey Jarvis, what time is it?')).toEqual({
      detected: false,
      question: '',
    });
  });

  it('ignores unrelated or empty speech', () => {
    expect(detectWakeWord('')).toEqual({detected: false, question: ''});
    expect(detectWakeWord('   ')).toEqual({detected: false, question: ''});
    expect(detectWakeWord('what is the weather')).toEqual({
      detected: false,
      question: '',
    });
    expect(detectWakeWord('सिरी')).toEqual({detected: false, question: ''});
  });
});
