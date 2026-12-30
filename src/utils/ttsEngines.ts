import type {TtsEngine} from 'react-native-native-text-to-speech';

export type EngineOption = {
  value: string;
  label: string;
  sublabel?: string;
};

/**
 * Builds the engine picker list. The synthetic system-default row describes
 * what choosing it does instead of repeating the current engine's package
 * name, which made the default and the real engine look like duplicates.
 */
export function buildEngineOptions(engines: TtsEngine[]): EngineOption[] {
  return [
    {
      value: '',
      label: 'System default engine',
      sublabel: 'Uses the system default',
    },
    ...engines.map(engine => ({
      value: engine.name,
      label: engine.label || engine.name,
      sublabel: engine.name,
    })),
  ];
}
