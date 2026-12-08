/**
 * Address of the Go backend in `backend/`.
 *
 * - Android emulator: `10.0.2.2` is the host machine as seen from inside the
 *   emulator, so the default works without changes.
 * - Physical device: replace this with the computer's LAN address, for example
 *   `http://192.168.1.20:8080`. The phone and the computer must be on the same
 *   Wi-Fi network.
 *
 * Plain HTTP is only allowed in debug builds (see
 * `android/app/src/debug/AndroidManifest.xml`). A release build needs HTTPS.
 */
export const BACKEND_BASE_URL = 'http://10.0.2.2:8080';
