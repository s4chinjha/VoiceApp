import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';

const mockAssistant = {
  speech: {
    transcript: '',
    partialText: '',
    isActive: false,
    starting: false,
    status: 'idle',
    volume: 0,
    capabilities: {serviceAvailable: true},
  },
  tts: {
    speaking: false,
    progress: 0,
  },
  phase: 'idle',
  reply: '',
  error: null,
  thinking: false,
  handsFree: false,
  wakeEnabled: true,
  wakeListening: false,
  toggleMic: jest.fn(),
  stop: jest.fn(),
  clearConversation: jest.fn(),
  setWakeEnabled: jest.fn(),
};

jest.mock('@react-navigation/native', () => ({
  useIsFocused: () => true,
}));

jest.mock('../src/hooks/useVoiceAssistant', () => ({
  useVoiceAssistant: () => mockAssistant,
}));

jest.mock('../src/utils/clipboard', () => ({
  copyToClipboard: jest.fn(),
}));

import {SpeechToTextScreen} from '../src/screens/SpeechToTextScreen';

describe('Voice Assistant screen', () => {
  test('shows the wake controls without the language row or detected language text', async () => {
    let renderer!: ReturnType<typeof TestRenderer.create>;
    await act(async () => {
      renderer = TestRenderer.create(<SpeechToTextScreen />);
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain('Wake word: Siri');
    expect(rendered).not.toContain('Auto');
    expect(rendered).not.toContain('English');
    expect(rendered).not.toContain('हिन्दी');
    expect(rendered).not.toContain('detected');

    await act(async () => {
      renderer.unmount();
    });
  });
});
