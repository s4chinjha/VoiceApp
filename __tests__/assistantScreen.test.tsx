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
    initialising: false,
    languageTag: 'en-IN',
    voicesLoading: false,
    previewingVoice: null,
    voiceName: 'en-in-language',
    voices: [
      {
        name: 'en-in-language',
        languageTag: 'en-IN',
        displayName: 'English (India)',
        quality: 'high',
        latency: 'normal',
        networkRequired: false,
        notInstalled: false,
        isDefault: true,
      },
    ],
    selectVoice: jest.fn(),
    preview: jest.fn(),
    refreshVoices: jest.fn(),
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

jest.mock('react-native-safe-area-context', () => {
  const ReactLib = jest.requireActual<typeof import('react')>('react');
  const {View} = jest.requireActual<typeof import('react-native')>(
    'react-native',
  );
  return {
    SafeAreaView: ({
      children,
      ...props
    }: {
      children: React.ReactNode;
      [key: string]: unknown;
    }) => ReactLib.createElement(View, props, children),
    useSafeAreaInsets: () => ({top: 0, right: 0, bottom: 0, left: 0}),
  };
});

jest.mock('../src/hooks/useVoiceAssistant', () => ({
  useVoiceAssistant: () => mockAssistant,
}));

jest.mock('../src/utils/clipboard', () => ({
  copyToClipboard: jest.fn(),
}));

import {SpeechToTextScreen} from '../src/screens/SpeechToTextScreen';

describe('Voice Assistant screen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('shows the wake controls without the language row or detected language text', async () => {
    let renderer!: ReturnType<typeof TestRenderer.create>;
    await act(async () => {
      renderer = TestRenderer.create(<SpeechToTextScreen />);
    });

    const rendered = JSON.stringify(renderer.toJSON());
    expect(rendered).toContain('Wake word: Siri');
    expect(rendered).toContain('Voice: English (India)');
    expect(rendered).not.toContain('Auto');
    expect(rendered).not.toContain('English, en-IN');
    expect(rendered).not.toContain('"English"');
    expect(rendered).not.toContain('हिन्दी');
    expect(rendered).not.toContain('detected');

    await act(async () => {
      renderer.unmount();
    });
  });

  test('previews the selected language sample from the voice picker', async () => {
    let renderer!: ReturnType<typeof TestRenderer.create>;
    await act(async () => {
      renderer = TestRenderer.create(<SpeechToTextScreen />);
    });

    const field = renderer.root.find(
      node =>
        node.props.accessibilityLabel === 'Voice: English (India)' &&
        typeof node.props.onPress === 'function',
    );
    await act(async () => {
      field.props.onPress();
    });

    const preview = renderer.root.find(
      node =>
        node.props.accessibilityLabel === '▶ Preview English (India)' &&
        typeof node.props.onPress === 'function',
    );
    await act(async () => {
      preview.props.onPress();
    });

    expect(mockAssistant.tts.preview).toHaveBeenCalledWith(
      'en-in-language',
      'Hello, I am your assistant.',
    );

    await act(async () => {
      renderer.unmount();
    });
  });
});
