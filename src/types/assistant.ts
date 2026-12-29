/**
 * What the voice screen is doing right now. Derived from the speech and
 * text-to-speech hooks rather than stored, so the UI cannot drift out of sync
 * with the native engines.
 */
export type AssistantPhase =
  | 'idle'
  | 'waiting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'error';

export const ASSISTANT_PHASE_LABEL: Record<AssistantPhase, string> = {
  idle: 'Ready',
  waiting: 'Say Jarvis',
  listening: 'Listening',
  thinking: 'Thinking',
  speaking: 'Speaking',
  error: 'Error',
};
