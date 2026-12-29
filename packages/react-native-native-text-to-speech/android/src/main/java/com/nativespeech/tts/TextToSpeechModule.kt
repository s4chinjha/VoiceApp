package com.nativespeech.tts

import android.util.Log
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableMap
import com.nativespeech.tts.specs.NativeTextToSpeechSpec

/**
 * TurboModule entry point for text to speech.
 *
 * The engine is only shut down when the host is destroyed or the module is
 * invalidated, so playback can continue while the user moves between tabs.
 */
class TextToSpeechModule(reactContext: ReactApplicationContext) :
    NativeTextToSpeechSpec(reactContext), LifecycleEventListener {

    companion object {
        const val NAME = "NativeTextToSpeech"
        private const val TAG = NAME
    }

    private val manager = TextToSpeechManager(reactContext) { event, payload ->
        emitToJavaScript(event, payload)
    }

    init {
        reactContext.addLifecycleEventListener(this)
    }

    override fun getName(): String = NAME

    override fun initialize(engineName: String, promise: Promise) =
        manager.initialize(engineName, promise)

    override fun getEngines(promise: Promise) = manager.getEngines(promise)

    override fun getLanguages(promise: Promise) = manager.getLanguages(promise)

    override fun getVoices(languageTag: String, promise: Promise) =
        manager.getVoices(languageTag, promise)

    override fun setLanguage(languageTag: String, promise: Promise) =
        manager.setLanguage(languageTag, promise)

    override fun setVoice(voiceName: String, promise: Promise) =
        manager.setVoice(voiceName, promise)

    override fun setSpeechRate(rate: Double) = manager.setSpeechRate(rate)

    override fun setPitch(pitch: Double) = manager.setPitch(pitch)

    override fun speak(text: String, append: Boolean, promise: Promise) =
        manager.speak(text, append, promise)

    override fun previewVoice(voiceName: String, sampleText: String, promise: Promise) =
        manager.previewVoice(voiceName, sampleText, promise)

    override fun stop() = manager.stop()

    override fun restoreDefaults(promise: Promise) = manager.restoreDefaults(promise)

    override fun shutdown() = manager.release()

    override fun invalidate() {
        reactApplicationContext.removeLifecycleEventListener(this)
        manager.release()
        super.invalidate()
    }

    // ------------------------------------------------------- lifecycle hooks

    override fun onHostResume() = Unit

    /** Speech may keep playing in the background; Android's engine owns audio focus. */
    override fun onHostPause() = Unit

    override fun onHostDestroy() = manager.release()

    private fun emitToJavaScript(event: String, payload: WritableMap) {
        try {
            if (reactApplicationContext.hasActiveReactInstance()) {
                reactApplicationContext.emitDeviceEvent(event, payload)
            }
        } catch (throwable: Throwable) {
            Log.w(TAG, "Could not emit $event", throwable)
        }
    }
}
