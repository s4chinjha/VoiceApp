import type {SpeechStatus} from '../types/speech';

/**
 * What the 2-second silence timer should do.
 *
 * - `wait` — the recogniser has heard the end and its final is on the way.
 * - `finalise` — only partial text exists, so ask for the final before sending.
 * - `send` — nothing is open; send what has already been accumulated.
 */
export type SilenceAction = 'wait' | 'finalise' | 'send';

export function decideSilenceAction(
  status: SpeechStatus,
  partialText: string,
): SilenceAction {
  if (status === 'processing') {
    return 'wait';
  }
  if (
    (status === 'listening' || status === 'speechDetected') &&
    partialText.trim()
  ) {
    return 'finalise';
  }
  return 'send';
}
