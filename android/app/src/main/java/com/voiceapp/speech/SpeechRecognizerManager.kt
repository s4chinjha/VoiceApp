package com.voiceapp.speech

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognitionService
import android.speech.RecognitionSupport
import android.speech.RecognitionSupportCallback
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.voiceapp.audio.AudioSessionCoordinator
import java.util.Locale
import java.util.concurrent.Executor

/**
 * Wraps android.speech.SpeechRecognizer.
 *
 * Threading rule: SpeechRecognizer may only be created, started, stopped and
 * destroyed on the main thread. React Native calls module methods on its own
 * native modules thread, so every public method hops to the main looper.
 *
 * Session rule: one utterance per startListening(). Android has no continuous
 * mode, so "continuous" here means the manager restarts the session after each
 * result or recoverable error, with a small delay and a failure cap.
 */
class SpeechRecognizerManager(
    private val context: ReactApplicationContext,
    private val emitEvent: (String, WritableMap) -> Unit,
) {

    companion object {
        private const val TAG = "SpeechRecognizerManager"

        const val EVENT_READY = "SpeechToText:onSpeechStart"
        const val EVENT_SPEECH_DETECTED = "SpeechToText:onSpeechDetected"
        const val EVENT_END_OF_SPEECH = "SpeechToText:onSpeechEnd"
        const val EVENT_PARTIAL = "SpeechToText:onPartialResult"
        const val EVENT_FINAL = "SpeechToText:onFinalResult"
        const val EVENT_CANCELLED = "SpeechToText:onSpeechCancelled"
        const val EVENT_ERROR = "SpeechToText:onSpeechError"
        const val EVENT_VOLUME = "SpeechToText:onVolumeChanged"

        private const val RESTART_DELAY_MS = 350L
        private const val MAX_CONSECUTIVE_FAILURES = 3
        private const val VOLUME_THROTTLE_MS = 120L
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private val mainExecutor: Executor = Executor { command -> mainHandler.post(command) }

    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    // True from startListening() until a final result, an error we handle, or
    // an explicit cancel/destroy. The platform can deliver callbacks from the
    // previous session after we have already stopped it; those must not reach
    // the UI or start another turn.
    private var sessionActive = false
    // Incremented whenever a recogniser is abandoned, so a late callback from
    // the platform cannot be mistaken for the session that replaced it.
    private var sessionId = 0

    private var requestedLanguageTag: String = ""
    private var wantPartialResults: Boolean = true
    private var continuous: Boolean = false
    // True for the session that listens for an interruption while the reply is
    // being read aloud. It is the only session allowed to start without
    // silencing text to speech.
    private var bargeIn: Boolean = false
    // True for the in-app wake-word listener. Recoverable silence/timeout
    // errors restart quietly forever until it is cancelled or hears the wake
    // word, instead of showing "No speech was recognised".
    private var keepAlive: Boolean = false
    private var useOnDevice: Boolean = false
    private var preferOffline: Boolean = false
    private var languageDetection: Boolean = false
    private var detectionAllowedLanguages: List<String> = emptyList()
    // Reported by onLanguageDetection() on Android 14+, kept until the final
    // result for the same utterance is emitted.
    private var detectedLanguage: String? = null

    private var userStopped: Boolean = true
    private var consecutiveFailures: Int = 0
    private var restartScheduled: Boolean = false
    private var lastVolumeEmit: Long = 0L

    // ---------------------------------------------------------------- public

    fun getCapabilities(promise: Promise) {
        try {
            val map = Arguments.createMap()
            map.putBoolean("serviceAvailable", isServiceAvailable())
            map.putBoolean("onDeviceAvailable", isOnDeviceAvailable())
            map.putBoolean("languagesQueryable", Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU)
            map.putBoolean("permissionGranted", hasRecordPermission())
            map.putInt("apiLevel", Build.VERSION.SDK_INT)
            map.putArray("services", recognitionServices())
            promise.resolve(map)
        } catch (throwable: Throwable) {
            promise.reject("CAPABILITIES_FAILED", throwable.message ?: "Could not read capabilities")
        }
    }

    /**
     * Languages reported by the recognition service.
     *
     * Only Android 13+ (API 33) exposes this through checkRecognitionSupport().
     * Older versions have no public API for it, so we return an empty list and
     * let the UI fall back to a manual BCP-47 tag.
     */
    fun getSupportedLocales(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            promise.resolve(Arguments.createArray())
            return
        }
        if (!isServiceAvailable()) {
            promise.reject("SERVICE_UNAVAILABLE", "No speech recognition service is available.")
            return
        }

        onMain {
            val engine = try {
                SpeechRecognizer.createSpeechRecognizer(context)
            } catch (throwable: Throwable) {
                null
            }
            if (engine == null) {
                promise.reject("SERVICE_UNAVAILABLE", "The recognition service could not be bound.")
                return@onMain
            }

            try {
                engine.checkRecognitionSupport(
                    buildIntent(),
                    mainExecutor,
                    object : RecognitionSupportCallback {
                        override fun onError(error: Int) {
                            destroyQuietly(engine)
                            promise.reject(errorCodeName(error), describeError(error))
                        }

                        override fun onSupportResult(support: RecognitionSupport) {
                            destroyQuietly(engine)
                            try {
                                promise.resolve(localesToArray(support))
                            } catch (throwable: Throwable) {
                                promise.reject(
                                    "SUPPORT_QUERY_FAILED",
                                    throwable.message ?: "Could not read the support result",
                                )
                            }
                        }
                    },
                )
            } catch (throwable: Throwable) {
                destroyQuietly(engine)
                promise.reject(
                    "SUPPORT_QUERY_FAILED",
                    throwable.message ?: "checkRecognitionSupport failed",
                )
            }
        }
    }

    fun getDeviceLocales(promise: Promise) {
        try {
            val array = Arguments.createArray()
            val locales = LocaleListCompat.locales()
            for (locale in locales) {
                val map = Arguments.createMap()
                map.putString("tag", locale.toLanguageTag())
                map.putString("displayName", locale.getDisplayName(Locale.getDefault()))
                map.putBoolean("installed", false)
                map.putBoolean("downloadable", false)
                map.putBoolean("online", false)
                array.pushMap(map)
            }
            promise.resolve(array)
        } catch (throwable: Throwable) {
            promise.reject("LOCALES_FAILED", throwable.message ?: "Could not read device locales")
        }
    }

    fun downloadLanguageModel(languageTag: String, promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            promise.reject(
                "UNSUPPORTED",
                "Downloading an on-device model requires Android 13 or newer.",
            )
            return
        }
        if (!isOnDeviceAvailable()) {
            promise.reject("ON_DEVICE_UNAVAILABLE", "This device has no on-device recogniser.")
            return
        }

        onMain {
            val engine = try {
                SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            } catch (throwable: Throwable) {
                null
            }
            if (engine == null) {
                promise.reject("ON_DEVICE_UNAVAILABLE", "The on-device recogniser could not be created.")
                return@onMain
            }

            val intent = buildIntent().apply {
                if (languageTag.isNotBlank()) {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
                }
            }

            try {
                engine.triggerModelDownload(
                    intent,
                    mainExecutor,
                    object : android.speech.ModelDownloadListener {
                        override fun onSuccess() {
                            destroyQuietly(engine)
                            promise.resolve(true)
                        }

                        override fun onError(error: Int) {
                            destroyQuietly(engine)
                            promise.reject(errorCodeName(error), describeError(error))
                        }

                        override fun onScheduled() {
                            Log.d(TAG, "Model download scheduled for $languageTag")
                        }

                        override fun onProgress(percent: Int) {
                            Log.d(TAG, "Model download progress: $percent%")
                        }
                    },
                )
            } catch (throwable: Throwable) {
                destroyQuietly(engine)
                promise.reject("DOWNLOAD_FAILED", throwable.message ?: "Model download failed")
            }
        }
    }

    fun startListening(options: ReadableMap, promise: Promise) {
        onMain {
            if (!hasRecordPermission()) {
                promise.reject(
                    "PERMISSION_DENIED",
                    "RECORD_AUDIO permission has not been granted.",
                )
                return@onMain
            }
            if (!isServiceAvailable()) {
                promise.reject("SERVICE_UNAVAILABLE", "No speech recognition service is available.")
                return@onMain
            }

            requestedLanguageTag = options.stringOrEmpty("languageTag")
            detectedLanguage = null
            wantPartialResults = options.booleanOrDefault("partialResults", true)
            continuous = options.booleanOrDefault("continuous", false)
            bargeIn = options.booleanOrDefault("bargeIn", false)
            keepAlive = options.booleanOrDefault("keepAlive", false)
            preferOffline = options.booleanOrDefault("preferOffline", false)
            useOnDevice = options.booleanOrDefault("useOnDevice", false)
            languageDetection = options.booleanOrDefault("languageDetection", false)
            detectionAllowedLanguages =
                options.stringList("languageDetectionAllowedLanguages")

            if (useOnDevice && !isOnDeviceAvailable()) {
                promise.reject(
                    "ON_DEVICE_UNAVAILABLE",
                    "On-device recognition is not available on this device.",
                )
                return@onMain
            }

            userStopped = false
            consecutiveFailures = 0
            cancelScheduledRestart()

            AudioSessionCoordinator.beforeMicrophoneCapture(
                AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
                keepTextToSpeech = bargeIn,
            )

            val started = startSession()
            if (started) {
                promise.resolve(null)
            } else {
                promise.reject("CLIENT_ERROR", "The recogniser could not start listening.")
            }
        }
    }

    fun stopListening() {
        onMain {
            userStopped = true
            continuous = false
            cancelScheduledRestart()
            val current = recognizer
            if (current == null || !listening) {
                AudioSessionCoordinator.releaseMicrophone(
                    AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
                )
                return@onMain
            }
            try {
                // stopListening() asks the service for a final result.
                current.stopListening()
            } catch (throwable: Throwable) {
                Log.w(TAG, "stopListening failed", throwable)
                emitEvent(EVENT_END_OF_SPEECH, Arguments.createMap())
            }
        }
    }

    fun cancelSession() {
        onMain {
            userStopped = true
            continuous = false
            bargeIn = false
            keepAlive = false
            detectedLanguage = null
            // Set this before cancel(): while the service connection is down,
            // the platform reports ERROR_SERVER_DISCONNECTED in response to a
            // cancel. That is not a failure the user needs to see.
            sessionActive = false
            sessionId += 1
            cancelScheduledRestart()
            val current = recognizer
            listening = false
            if (current != null) {
                try {
                    current.cancel()
                } catch (throwable: Throwable) {
                    Log.w(TAG, "cancel failed", throwable)
                }
            }
            AudioSessionCoordinator.releaseMicrophone(
                AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
            )
            emitEvent(EVENT_CANCELLED, Arguments.createMap())
        }
    }

    /**
     * Drops the interruption-listening session without telling JavaScript.
     * Called when playback finishes and a normal session is about to replace
     * it, so a cancelled event would race with that new session.
     */
    fun cancelBargeIn() = onMain { quietCancel() }

    /**
     * Drops the wake-word listening session without telling JavaScript.
     * Called when the wake word is heard, the Assistant tab loses focus, or
     * the wake switch is turned off.
     */
    fun cancelWake() = onMain { quietCancel() }

    private fun quietCancel() {
        bargeIn = false
        keepAlive = false
        userStopped = true
        continuous = false
        detectedLanguage = null
        sessionActive = false
        sessionId += 1
        cancelScheduledRestart()
        val current = recognizer
        listening = false
        if (current != null) {
            try {
                current.cancel()
            } catch (throwable: Throwable) {
                Log.w(TAG, "quiet cancel failed", throwable)
            }
        }
        AudioSessionCoordinator.releaseMicrophone(
            AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
        )
    }

    fun release() {
        onMain {
            userStopped = true
            continuous = false
            bargeIn = false
            keepAlive = false
            cancelScheduledRestart()
            destroyRecognizer()
            AudioSessionCoordinator.releaseMicrophone(
                AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
            )
        }
    }

    // --------------------------------------------------------------- session

    private fun startSession(): Boolean {
        destroyRecognizer()
        // A new utterance may be in another language.
        detectedLanguage = null

        val engine = try {
            if (useOnDevice && isOnDeviceAvailable()) {
                SpeechRecognizer.createOnDeviceSpeechRecognizer(context)
            } else {
                SpeechRecognizer.createSpeechRecognizer(context)
            }
        } catch (throwable: Throwable) {
            Log.e(TAG, "Could not create recogniser", throwable)
            null
        }

        if (engine == null) {
            listening = false
            return false
        }

        recognizer = engine
        engine.setRecognitionListener(SessionListener(++sessionId))

        return try {
            sessionActive = true
            engine.startListening(buildIntent())
            listening = true
            true
        } catch (throwable: Throwable) {
            Log.e(TAG, "startListening failed", throwable)
            sessionActive = false
            destroyQuietly(engine)
            recognizer = null
            listening = false
            false
        }
    }

    private fun scheduleRestart() {
        if (restartScheduled || userStopped || !continuous) {
            return
        }
        restartScheduled = true
        mainHandler.postDelayed({
            restartScheduled = false
            if (userStopped || !continuous) {
                return@postDelayed
            }
            if (consecutiveFailures > MAX_CONSECUTIVE_FAILURES) {
                continuous = false
                emitError(
                    "TOO_MANY_FAILURES",
                    "Continuous listening stopped after repeated failures.",
                )
                return@postDelayed
            }
            val started = startSession()
            if (!started) {
                consecutiveFailures += 1
                scheduleRestart()
            }
        }, RESTART_DELAY_MS)
    }

    private fun cancelScheduledRestart() {
        restartScheduled = false
        mainHandler.removeCallbacksAndMessages(null)
    }

    private fun destroyRecognizer() {
        // destroy() shuts the client down through the system service. While the
        // service is reconnecting, that shutdown is answered with
        // ERROR_SERVER_DISCONNECTED, so the old session is invalidated first.
        sessionActive = false
        sessionId += 1
        listening = false
        val current = recognizer ?: return
        recognizer = null
        destroyQuietly(current)
    }

    private fun destroyQuietly(engine: SpeechRecognizer) {
        try {
            engine.destroy()
        } catch (throwable: Throwable) {
            Log.w(TAG, "destroy failed", throwable)
        }
    }

    // -------------------------------------------------------------- listener

    /**
     * One listener per recogniser. The platform can deliver a callback from a
     * recogniser that was already cancelled or destroyed; comparing [id] with
     * the current [sessionId] drops it before it reaches the UI.
     */
    private inner class SessionListener(private val id: Int) : RecognitionListener {
        private fun isCurrent(): Boolean = sessionActive && id == sessionId

        override fun onReadyForSpeech(params: Bundle?) {
            if (!isCurrent()) {
                return
            }
            emitEvent(EVENT_READY, Arguments.createMap())
        }

        override fun onBeginningOfSpeech() {
            if (!isCurrent()) {
                return
            }
            emitEvent(EVENT_SPEECH_DETECTED, Arguments.createMap())
        }

        override fun onRmsChanged(rmsdB: Float) {
            if (!isCurrent()) {
                return
            }
            val now = System.currentTimeMillis()
            if (now - lastVolumeEmit < VOLUME_THROTTLE_MS) {
                return
            }
            lastVolumeEmit = now
            val map = Arguments.createMap()
            map.putDouble("rms", rmsdB.toDouble())
            emitEvent(EVENT_VOLUME, map)
        }

        override fun onBufferReceived(buffer: ByteArray?) = Unit

        override fun onEndOfSpeech() {
            if (!isCurrent()) {
                return
            }
            listening = false
            emitEvent(EVENT_END_OF_SPEECH, Arguments.createMap())
        }

        override fun onError(error: Int) {
            if (!isCurrent()) {
                Log.i(TAG, "Ignoring error $error from an abandoned session")
                return
            }
            handleError(error)
        }

        override fun onResults(results: Bundle?) {
            if (!isCurrent()) {
                Log.i(TAG, "Ignoring a result from an abandoned session")
                return
            }
            handleResults(results)
        }

        /**
         * Android 14+ only, and only when detection was requested. The tag is
         * not part of the results bundle, so it has to be captured here.
         */
        override fun onLanguageDetection(results: Bundle) {
            if (!isCurrent()) {
                return
            }
            val tag = results.getString(SpeechRecognizer.DETECTED_LANGUAGE)
            if (!tag.isNullOrBlank()) {
                detectedLanguage = tag
            }
        }

        override fun onPartialResults(partialResults: Bundle?) {
            if (!isCurrent() || !wantPartialResults) {
                return
            }
            val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                ?.firstOrNull()
                .orEmpty()
            if (text.isBlank()) {
                return
            }
            val map = Arguments.createMap()
            map.putString("text", text)
            emitEvent(EVENT_PARTIAL, map)
        }

        override fun onEvent(eventType: Int, params: Bundle?) = Unit
    }

    private fun handleResults(results: Bundle?) {
        if (!sessionActive) {
            Log.i(TAG, "Ignoring a result from a session that has already ended")
            return
        }
        sessionActive = false
        listening = false
        consecutiveFailures = 0

        val text = results
            ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
            ?.firstOrNull()
            .orEmpty()
        val confidence = results
            ?.getFloatArray(SpeechRecognizer.CONFIDENCE_SCORES)
            ?.firstOrNull()
            ?.toDouble()
            ?: 0.0

        val map = Arguments.createMap()
        map.putString("text", text)
        map.putDouble("confidence", confidence)
        map.putString("languageTag", detectedLanguage ?: requestedLanguageTag)
        emitEvent(EVENT_FINAL, map)

        if (continuous && !userStopped) {
            scheduleRestart()
        } else {
            AudioSessionCoordinator.releaseMicrophone(
                AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
            )
        }
    }

    private fun handleError(error: Int) {
        Log.w(
            TAG,
            "onError $error (continuous=$continuous, userStopped=$userStopped, " +
                "sessionActive=$sessionActive)",
        )
        listening = false

        // While the service connection is down, the platform answers cancel()
        // and destroy() with ERROR_SERVER_DISCONNECTED. The session in question
        // was already finished on purpose, so there is nothing to report.
        if (!sessionActive) {
            return
        }
        sessionActive = false

        val recoverable = error == SpeechRecognizer.ERROR_NO_MATCH ||
            error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ||
            error == SpeechRecognizer.ERROR_SERVER_DISCONNECTED

        if (recoverable && continuous && !userStopped) {
            // The interruption monitor and wake-word listener wait through
            // silence that can last longer than the normal failure budget. A
            // timeout or no-match there only means nobody has spoken yet, so it
            // must not stop them. Normal sessions still stop after repeated
            // failures instead of looping forever.
            if (!bargeIn && !keepAlive) {
                consecutiveFailures += 1
            }
            // A dropped connection is a transport problem, not the end of an
            // utterance. The next session usually reconnects, so retry instead
            // of ending hands-free mode. Do not emit end-of-speech for those or
            // for a keep-alive listener: the user did not finish speaking, and
            // the timer should not finalise.
            if (!keepAlive && error != SpeechRecognizer.ERROR_SERVER_DISCONNECTED) {
                emitEvent(EVENT_END_OF_SPEECH, Arguments.createMap())
            }
            scheduleRestart()
            return
        }

        continuous = false
        userStopped = true
        emitEvent(EVENT_END_OF_SPEECH, Arguments.createMap())
        emitError(errorCodeName(error), describeError(error))
        AudioSessionCoordinator.releaseMicrophone(
            AudioSessionCoordinator.MicOwner.SPEECH_RECOGNIZER,
        )
    }

    private fun emitError(code: String, message: String) {
        val map = Arguments.createMap()
        map.putString("code", code)
        map.putString("message", message)
        emitEvent(EVENT_ERROR, map)
    }

    // --------------------------------------------------------------- helpers

    private fun buildIntent(): Intent {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, wantPartialResults)
        intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3)
        intent.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, context.packageName)
        if (requestedLanguageTag.isNotBlank()) {
            intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, requestedLanguageTag)
        }
        if (preferOffline) {
            intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        }
        if (
            languageDetection &&
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE
        ) {
            // The service decides which of the allowed languages was spoken and
            // reports it through RecognitionListener.onLanguageDetection().
            intent.putExtra(RecognizerIntent.EXTRA_ENABLE_LANGUAGE_DETECTION, true)
            if (detectionAllowedLanguages.isNotEmpty()) {
                intent.putStringArrayListExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES,
                    ArrayList(detectionAllowedLanguages),
                )
            }
            // Detection alone only labels the audio; switching makes the
            // recogniser actually follow the language the user switched to.
            intent.putExtra(
                RecognizerIntent.EXTRA_ENABLE_LANGUAGE_SWITCH,
                RecognizerIntent.LANGUAGE_SWITCH_BALANCED,
            )
            if (detectionAllowedLanguages.isNotEmpty()) {
                intent.putStringArrayListExtra(
                    RecognizerIntent.EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES,
                    ArrayList(detectionAllowedLanguages),
                )
            }
        }
        return intent
    }

    private fun localesToArray(support: RecognitionSupport): WritableArray {
        fun normalise(values: List<String>?): Set<String> =
            values.orEmpty()
                .filter { it.isNotBlank() }
                .map { it.lowercase(Locale.ROOT) }
                .toSet()

        val installed = normalise(support.installedOnDeviceLanguages)
        val downloadable =
            normalise(support.supportedOnDeviceLanguages) + normalise(support.pendingOnDeviceLanguages)
        val online = normalise(support.onlineLanguages)

        val array = Arguments.createArray()
        (installed + downloadable + online)
            .sorted()
            .forEach { tag ->
                val map = Arguments.createMap()
                map.putString("tag", tag)
                map.putString("displayName", displayName(tag))
                map.putBoolean("installed", installed.contains(tag))
                map.putBoolean("downloadable", downloadable.contains(tag))
                map.putBoolean("online", online.contains(tag))
                array.pushMap(map)
            }
        return array
    }

    private fun displayName(tag: String): String {
        return try {
            val locale = Locale.forLanguageTag(tag)
            val name = locale.getDisplayName(Locale.getDefault())
            if (name.isNullOrBlank() || name.equals(tag, true)) tag else name
        } catch (throwable: Throwable) {
            tag
        }
    }

    @Suppress("DEPRECATION")
    private fun recognitionServices(): WritableArray {
        val array = Arguments.createArray()
        try {
            val intent = Intent(RecognitionService.SERVICE_INTERFACE)
            val services = context.packageManager.queryIntentServices(intent, 0)
            for (service in services) {
                val info = service.serviceInfo ?: continue
                val name = "${info.packageName}/${info.name}"
                array.pushString(name)
            }
        } catch (throwable: Throwable) {
            Log.w(TAG, "Could not query recognition services", throwable)
        }
        return array
    }

    private fun isServiceAvailable(): Boolean =
        try {
            SpeechRecognizer.isRecognitionAvailable(context)
        } catch (throwable: Throwable) {
            false
        }

    private fun isOnDeviceAvailable(): Boolean =
        try {
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                SpeechRecognizer.isOnDeviceRecognitionAvailable(context)
        } catch (throwable: Throwable) {
            false
        }

    private fun hasRecordPermission(): Boolean =
        context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

    private fun onMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            mainHandler.post(block)
        }
    }

    private fun errorCodeName(error: Int): String = when (error) {
        SpeechRecognizer.ERROR_AUDIO -> "AUDIO"
        SpeechRecognizer.ERROR_CLIENT -> "CLIENT"
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "INSUFFICIENT_PERMISSIONS"
        SpeechRecognizer.ERROR_NETWORK -> "NETWORK"
        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "NETWORK_TIMEOUT"
        SpeechRecognizer.ERROR_NO_MATCH -> "NO_MATCH"
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "RECOGNIZER_BUSY"
        SpeechRecognizer.ERROR_SERVER -> "SERVER"
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "SPEECH_TIMEOUT"
        SpeechRecognizer.ERROR_TOO_MANY_REQUESTS -> "TOO_MANY_REQUESTS"
        SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> "SERVER_DISCONNECTED"
        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "LANGUAGE_NOT_SUPPORTED"
        SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "LANGUAGE_UNAVAILABLE"
        SpeechRecognizer.ERROR_CANNOT_CHECK_SUPPORT -> "CANNOT_CHECK_SUPPORT"
        else -> "UNKNOWN_$error"
    }

    private fun describeError(error: Int): String = when (error) {
        SpeechRecognizer.ERROR_AUDIO -> "The recogniser could not read audio from the microphone."
        SpeechRecognizer.ERROR_CLIENT -> "The recogniser was used incorrectly, usually because the session was busy."
        SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is missing."
        SpeechRecognizer.ERROR_NETWORK -> "The recogniser needs a network connection and none is available."
        SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "The network recognition request timed out."
        SpeechRecognizer.ERROR_NO_MATCH -> "No speech was recognised. Try speaking closer to the microphone."
        SpeechRecognizer.ERROR_RECOGNIZER_BUSY -> "Another recognition session is already running."
        SpeechRecognizer.ERROR_SERVER -> "The recognition server returned an error."
        SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech was detected before the service timed out."
        SpeechRecognizer.ERROR_TOO_MANY_REQUESTS -> "The recognition service is receiving too many requests."
        SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> "The connection to the recognition service was lost."
        SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED -> "The selected language is not supported by the recogniser."
        SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "The selected language is not available right now."
        SpeechRecognizer.ERROR_CANNOT_CHECK_SUPPORT -> "The recogniser could not check language support."
        else -> "Speech recognition failed with error code $error."
    }

    private fun ReadableMap.stringOrEmpty(key: String): String =
        if (hasKey(key) && !isNull(key)) getString(key).orEmpty() else ""

    private fun ReadableMap.booleanOrDefault(key: String, fallback: Boolean): Boolean =
        if (hasKey(key) && !isNull(key)) getBoolean(key) else fallback

    private fun ReadableMap.stringList(key: String): List<String> {
        if (!hasKey(key) || isNull(key)) {
            return emptyList()
        }
        val array = getArray(key) ?: return emptyList()
        return (0 until array.size())
            .mapNotNull { index ->
                if (array.isNull(index)) null else array.getString(index)
            }
            .filter { it.isNotBlank() }
    }

    /** LocaleList without pulling in androidx or an API-level branch. */
    private object LocaleListCompat {
        fun locales(): List<Locale> {
            val list = android.os.LocaleList.getDefault()
            return (0 until list.size()).map { index -> list[index] }
        }
    }
}
