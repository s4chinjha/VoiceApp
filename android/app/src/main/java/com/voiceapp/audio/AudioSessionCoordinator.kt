package com.voiceapp.audio

import android.util.Log

/**
 * Single place that decides who may hold the microphone.
 *
 * Android gives no cross-app arbitration: if two of our own components call
 * SpeechRecognizer at the same time, one of them receives ERROR_RECOGNIZER_BUSY
 * or ERROR_CLIENT. Text to speech also competes for the audio path, so it has
 * to be silenced before capture starts.
 *
 * The in-app wake listener runs through SpeechRecognizerManager, so it also
 * claims MicOwner.SPEECH_RECOGNIZER. MicOwner.WAKE_WORD is reserved for a
 * future separate always-on detector.
 */
object AudioSessionCoordinator {

    private const val TAG = "AudioSession"

    enum class MicOwner {
        NONE,
        SPEECH_RECOGNIZER,
        WAKE_WORD,
    }

    private var stopTextToSpeech: (() -> Unit)? = null
    private var owner: MicOwner = MicOwner.NONE

    @Synchronized
    fun registerTextToSpeech(stopper: () -> Unit) {
        stopTextToSpeech = stopper
    }

    @Synchronized
    fun unregisterTextToSpeech() {
        stopTextToSpeech = null
    }

    /**
     * Called immediately before a component starts capturing audio.
     * Any text-to-speech playback is stopped, because speaking and listening at
     * the same time produces feedback and on some devices a busy audio client.
     *
     * [keepTextToSpeech] is the one exception: the interruption listener starts
     * while the reply is still being read, so it must not silence it. The
     * recogniser's echo is filtered in JavaScript before it can stop playback.
     */
    @Synchronized
    fun beforeMicrophoneCapture(
        newOwner: MicOwner,
        keepTextToSpeech: Boolean = false,
    ) {
        owner = newOwner
        if (keepTextToSpeech) {
            return
        }
        try {
            stopTextToSpeech?.invoke()
        } catch (throwable: Throwable) {
            Log.w(TAG, "Could not stop text to speech before capture", throwable)
        }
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
