/**
 * Clipboard access, isolated in one file.
 *
 * React Native still ships `Clipboard` in core (marked deprecated). It works
 * on 0.88, so we avoid an extra native dependency. If a future React Native
 * removes it, only this file has to change to
 * `@react-native-clipboard/clipboard`.
 */
import {Clipboard} from 'react-native';

export function copyToClipboard(value: string): void {
  if (!value) {
    return;
  }
  Clipboard.setString(value);
}

export async function readClipboard(): Promise<string> {
  try {
    const value = await Clipboard.getString();
    return value ?? '';
  } catch {
    return '';
  }
}
