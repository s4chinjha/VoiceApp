package com.nativespeech.stt

import android.util.Log
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.nativespeech.stt.specs.NativeSpeechToTextSpec

/**
 * TurboModule entry point for speech recognition.
 *
 * Extends the codegen-generated NativeSpeechToTextSpec, which is produced from
 * src/NativeSpeechToText.ts. The generated class is abstract and declares
 * one abstract method per spec method, so this file cannot drift from the
 * TypeScript contract without failing the build.
 *
 * No @ReactMethod annotations are needed: TurboModules are dispatched through
 * the generated C++ glue, not through reflection.
 */
class SpeechToTextModule(reactContext: ReactApplicationContext) :
    NativeSpeechToTextSpec(reactContext), LifecycleEventListener {

    companion object {
        const val NAME = "NativeSpeechToText"
        private const val TAG = NAME
    }

    private val manager = SpeechRecognizerManager(reactContext) { event, payload ->
        emitToJavaScript(event, payload)
    }

    init {
        reactContext.addLifecycleEventListener(this)
    }

    override fun getName(): String = NAME

    override fun getCapabilities(promise: Promise) = manager.getCapabilities(promise)

    override fun getSupportedLocales(promise: Promise) = manager.getSupportedLocales(promise)

    override fun getDeviceLocales(promise: Promise) = manager.getDeviceLocales(promise)

    override fun downloadLanguageModel(languageTag: String, promise: Promise) =
        manager.downloadLanguageModel(languageTag, promise)

    override fun startListening(options: ReadableMap, promise: Promise) =
        manager.startListening(options, promise)

    override fun stopListening() = manager.stopListening()

    override fun cancelListening() = manager.cancelSession()

    override fun cancelBargeIn() = manager.cancelBargeIn()

    override fun cancelWake() = manager.cancelWake()

    override fun invalidate() {
        reactApplicationContext.removeLifecycleEventListener(this)
        manager.release()
        super.invalidate()
    }

    // ------------------------------------------------------- lifecycle hooks

    override fun onHostResume() = Unit

    /** Never keep the microphone open while the app is in the background. */
    override fun onHostPause() = manager.cancelSession()

    override fun onHostDestroy() = manager.release()

    private fun emitToJavaScript(event: String, payload: WritableMap) {
        try {
            if (reactApplicationContext.hasActiveReactInstance()) {
                // Public ReactContext API; works on the legacy bridge and in
                // bridgeless mode.
                reactApplicationContext.emitDeviceEvent(event, payload)
            }
        } catch (throwable: Throwable) {
            Log.w(TAG, "Could not emit $event", throwable)
        }
    }
}
