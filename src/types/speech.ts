/**
 * Application-level speech state. Deliberately separate from the native
 * contract: the UI talks in these words, Kotlin talks in Android error codes.
 */
export type SpeechStatus =
  | 'idle'
  | 'listening'
  | 'speechDetected'
  | 'processing'
  | 'completed'
  | 'error';

export const SPEECH_STATUS_LABEL: Record<SpeechStatus, string> = {
  idle: 'Ready',
  listening: 'Listening',
  speechDetected: 'Speech detected',
  processing: 'Processing',
  completed: 'Completed',
  error: 'Error',
};

export type SpeechCapabilityState = {
  serviceAvailable: boolean;
  onDeviceAvailable: boolean;
  languagesQueryable: boolean;
  permissionGranted: boolean;
  apiLevel: number;
  services: string[];
};
