package com.nativespeech.stt

/**
 * Tracks who inside this package currently holds the microphone.
 *
 * Playback coordination is left to the host app: stop the TTS package before
 * starting a normal session and leave playback running for a barge-in
 * interruption monitor.
 */
object AudioSessionCoordinator {

    enum class MicOwner {
        NONE,
        SPEECH_RECOGNIZER,
        WAKE_WORD,
    }

    private var owner: MicOwner = MicOwner.NONE

    @Synchronized
    fun beforeMicrophoneCapture(newOwner: MicOwner) {
        owner = newOwner
    }

    @Synchronized
    fun releaseMicrophone(component: MicOwner) {
        if (owner == component) {
            owner = MicOwner.NONE
        }
    }

    @Synchronized
    fun currentOwner(): MicOwner = owner
}
