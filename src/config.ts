/**
 * Address of the Go backend in `backend/`.
 *
 * - Physical device over USB: `127.0.0.1` works after
 *   `adb reverse tcp:8080 tcp:8080`, so the phone does not need Wi-Fi.
 * - Android emulator: use `http://10.0.2.2:8080`; `10.0.2.2` is the host
 *   machine as seen from inside the emulator.
 * - Physical device over Wi-Fi: use the computer's LAN address, for example
 *   `http://192.168.1.20:8080`, with both on the same network.
 *
 * Plain HTTP is only allowed in debug builds (see
 * `android/app/src/debug/AndroidManifest.xml`). A release build needs HTTPS.
 */
export const BACKEND_BASE_URL = 'http://127.0.0.1:8080';
