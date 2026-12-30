import {buildEngineOptions} from '../src/utils/ttsEngines';

describe('buildEngineOptions', () => {
  test('does not repeat the default engine package on the system-default row', () => {
    const engine = {
      name: 'com.google.android.tts',
      label: 'Speech Recognition and Synthesis from Google',
    };

    const options = buildEngineOptions([engine]);

    expect(options).toEqual([
      {
        value: '',
        label: 'System default engine',
        sublabel: 'Uses the system default',
      },
      {
        value: engine.name,
        label: engine.label,
        sublabel: engine.name,
      },
    ]);
    expect(options.filter(option => option.sublabel === engine.name)).toHaveLength(1);
  });

  test('keeps every installed engine and falls back to its package name', () => {
    const options = buildEngineOptions([
      {name: 'com.google.android.tts', label: 'Google'},
      {name: 'com.example.tts', label: ''},
    ]);

    expect(options.map(option => option.label)).toEqual([
      'System default engine',
      'Google',
      'com.example.tts',
    ]);
  });
});
