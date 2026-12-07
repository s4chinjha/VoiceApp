package com.voiceapp.tts

import android.media.AudioAttributes
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.voiceapp.audio.AudioSessionCoordinator
import java.util.Locale

/**
 * Wraps android.speech.tts.TextToSpeech.
 *
 * Things Android forces on this design:
 *  - Initialisation is asynchronous: nothing may be called before onInit(SUCCESS).
 *  - setLanguage() returns a code that distinguishes "supported", "needs data"
 *    and "not supported"; those are passed to JavaScript as-is.
 *  - Voices carry quality, latency and network flags, but no gender.
 *  - One utterance is capped at about 4000 characters, so long text is chunked
 *    by the JavaScript layer and queued with QUEUE_ADD.
 */
class TextToSpeechManager(
    private val context: ReactApplicationContext,
    private val emitEvent: (String, WritableMap) -> Unit,
) {

    companion object {
        private const val TAG = "TextToSpeechManager"

        const val EVENT_INITIALIZED = "TextToSpeech:onTtsInitialized"
        const val EVENT_STARTED = "TextToSpeech:onSpeechStarted"
        const val EVENT_PROGRESS = "TextToSpeech:onSpeechProgress"
        const val EVENT_COMPLETED = "TextToSpeech:onSpeechCompleted"
        const val EVENT_STOPPED = "TextToSpeech:onSpeechStopped"
        const val EVENT_ERROR = "TextToSpeech:onTtsError"
        const val EVENT_PREVIEW_FINISHED = "TextToSpeech:onPreviewFinished"

        private const val PREVIEW_PREFIX = "preview-"
        private const val INIT_TIMEOUT_MS = 8000L
        private const val MIN_RATE = 0.1f
        private const val MAX_RATE = 4.0f
        private const val MIN_PITCH = 0.3f
        private const val MAX_PITCH = 3.0f
    }

    private val mainHandler = Handler(Looper.getMainLooper())

    private var tts: TextToSpeech? = null
    private var initialized = false
    private var requestedEngine = ""
    private var enginePackage = ""
    private var rate = 1.0f
    private var pitch = 1.0f

    private var previewingVoiceName: String? = null
    private var savedVoice: Voice? = null

    init {
        // Text to speech must fall silent before any microphone capture, and
        // JavaScript must learn about it so its playback state does not stick.
        AudioSessionCoordinator.registerTextToSpeech { stopInternal(notify = true) }
    }

    // ---------------------------------------------------------------- public

    fun initialize(engineName: String, promise: Promise) {
        onMain {
            if (initialized && tts != null && engineName == requestedEngine) {
                promise.resolve(stateMap())
                return@onMain
            }

            teardown()

            var settled = false

            val timeout = Runnable {
                if (settled) {
                    return@Runnable
                }
                settled = true
                teardown()
                emitInitialized(false, engineName, "Timed out waiting for the engine")
                promise.reject(
                    "TTS_INIT_TIMEOUT",
                    "The text-to-speech engine did not finish initialising.",
                )
            }
            mainHandler.postDelayed(timeout, INIT_TIMEOUT_MS)

            val listener = TextToSpeech.OnInitListener { status ->
                mainHandler.removeCallbacks(timeout)
                if (settled) {
                    return@OnInitListener
                }
                settled = true

                val engine = tts
                if (status == TextToSpeech.SUCCESS && engine != null) {
                    initialized = true
                    requestedEngine = engineName
                    enginePackage = engineName.ifBlank { engine.defaultEngine ?: "" }

                    applyAudioAttributes(engine)
                    engine.setOnUtteranceProgressListener(progressListener)
                    engine.setSpeechRate(rate)
                    engine.setPitch(pitch)

                    emitInitialized(true, enginePackage, "")
                    promise.resolve(stateMap())
                } else {
                    initialized = false
                    tts = null
                    emitInitialized(false, engineName, "Android returned status $status")
                    promise.reject(
                        "TTS_INIT_FAILED",
                        "Android could not initialise the text-to-speech engine (status $status).",
                    )
                }
            }

            try {
                tts = if (engineName.isBlank()) {
                    TextToSpeech(context, listener)
                } else {
                    TextToSpeech(context, listener, engineName)
                }
            } catch (throwable: Throwable) {
                mainHandler.removeCallbacks(timeout)
                settled = true
                tts = null
                initialized = false
                promise.reject(
                    "TTS_INIT_FAILED",
                    throwable.message ?: "TextToSpeech could not be constructed.",
                )
            }
        }
    }

    fun getEngines(promise: Promise) {
        onMain {
            val array = Arguments.createArray()
            val engine = tts
            if (engine == null) {
                promise.resolve(array)
                return@onMain
            }

            val engines = try {
                engine.engines ?: emptyList()
            } catch (throwable: Throwable) {
                Log.w(TAG, "getEngines failed", throwable)
                emptyList<TextToSpeech.EngineInfo>()
            }
            val defaultName = try {
                engine.defaultEngine
            } catch (throwable: Throwable) {
                null
            }

            engines
                .sortedByDescending { info -> info.name == defaultName }
                .forEach { info ->
                    val map = Arguments.createMap()
                    map.putString("name", info.name)
                    map.putString("label", info.label ?: info.name)
                    array.pushMap(map)
                }
            promise.resolve(array)
        }
    }

    fun getLanguages(promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.reject("TTS_NOT_INITIALIZED", "The engine is not initialised.")
                return@onMain
            }

            val voices = voicesOf(engine)
            var locales = try {
                engine.availableLanguages?.toSet() ?: emptySet()
            } catch (throwable: Throwable) {
                emptySet()
            }
            if (locales.isEmpty()) {
                // Some engines only populate availableLanguages after
                // setLanguage(); voices are a reliable second source.
                locales = voices.map { voice -> voice.locale }.toSet()
            }

            val array = Arguments.createArray()
            locales
                .filter { locale -> locale != null }
                .sortedBy { locale -> locale.getDisplayName(Locale.getDefault()) }
                .forEach { locale ->
                    val availability = try {
                        engine.isLanguageAvailable(locale)
                    } catch (throwable: Throwable) {
                        TextToSpeech.LANG_NOT_SUPPORTED
                    }

                    val map = Arguments.createMap()
                    map.putString("tag", locale.toLanguageTag())
                    map.putString("displayName", locale.getDisplayName(Locale.getDefault()))
                    map.putInt("voiceCount", voices.count { voice -> voice.locale == locale })
                    map.putBoolean("missingData", availability == TextToSpeech.LANG_MISSING_DATA)
                    array.pushMap(map)
                }
            promise.resolve(array)
        }
    }

    fun getVoices(languageTag: String, promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.reject("TTS_NOT_INITIALIZED", "The engine is not initialised.")
                return@onMain
            }

            val voices = voicesOf(engine)
            val target = if (languageTag.isBlank()) null else Locale.forLanguageTag(languageTag)
            val defaultName = try {
                engine.defaultVoice?.name
            } catch (throwable: Throwable) {
                null
            }

            val filtered = voices.filter { voice ->
                if (target == null) {
                    true
                } else {
                    val locale = voice.locale
                    locale.toLanguageTag().equals(languageTag, ignoreCase = true) ||
                        locale.language.equals(target.language, ignoreCase = true)
                }
            }

            val array = Arguments.createArray()
            filtered
                .sortedWith(
                    compareBy(
                        { voice -> voice.name != defaultName },
                        { voice -> voice.isNetworkConnectionRequired },
                        { voice -> voice.name },
                    ),
                )
                .forEach { voice ->
                    val features = try {
                        voice.features
                    } catch (throwable: Throwable) {
                        null
                    }
                    val map = Arguments.createMap()
                    map.putString("name", voice.name)
                    map.putString("languageTag", voice.locale.toLanguageTag())
                    map.putString("displayName", voice.locale.getDisplayName(Locale.getDefault()))
                    map.putString("quality", qualityName(voice.quality))
                    map.putString("latency", latencyName(voice.latency))
                    map.putBoolean("networkRequired", voice.isNetworkConnectionRequired)
                    map.putBoolean(
                        "notInstalled",
                        features?.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED) == true,
                    )
                    map.putBoolean("isDefault", voice.name == defaultName)
                    array.pushMap(map)
                }
            promise.resolve(array)
        }
    }

    fun setLanguage(languageTag: String, promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.resolve(languageResult(false, "not_initialized", languageTag, ""))
                return@onMain
            }

            val locale = try {
                Locale.forLanguageTag(languageTag)
            } catch (throwable: Throwable) {
                promise.resolve(languageResult(false, "not_supported", languageTag, ""))
                return@onMain
            }

            val result = try {
                engine.setLanguage(locale)
            } catch (throwable: Throwable) {
                Log.w(TAG, "setLanguage failed", throwable)
                TextToSpeech.LANG_NOT_SUPPORTED
            }

            when (result) {
                TextToSpeech.LANG_MISSING_DATA ->
                    promise.resolve(languageResult(false, "missing_data", languageTag, ""))

                TextToSpeech.LANG_NOT_SUPPORTED ->
                    promise.resolve(languageResult(false, "not_supported", languageTag, ""))

                else -> {
                    val voice = try {
                        engine.voice
                    } catch (throwable: Throwable) {
                        null
                    }
                    promise.resolve(
                        languageResult(
                            true,
                            "available",
                            voice?.locale?.toLanguageTag() ?: languageTag,
                            voice?.name ?: "",
                        ),
                    )
                }
            }
        }
    }

    fun setVoice(voiceName: String, promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.resolve(voiceResult(false, voiceName, ""))
                return@onMain
            }

            val voice = voicesOf(engine).firstOrNull { candidate -> candidate.name == voiceName }
            if (voice == null) {
                promise.resolve(voiceResult(false, voiceName, ""))
                return@onMain
            }

            val result = try {
                engine.setVoice(voice)
            } catch (throwable: Throwable) {
                Log.w(TAG, "setVoice failed", throwable)
                TextToSpeech.ERROR
            }

            if (result == TextToSpeech.ERROR) {
                promise.resolve(voiceResult(false, voiceName, ""))
            } else {
                promise.resolve(
                    voiceResult(true, voice.name, voice.locale.toLanguageTag()),
                )
            }
        }
    }

    fun setSpeechRate(value: Double) {
        rate = clamp(value.toFloat(), MIN_RATE, MAX_RATE)
        onMain {
            try {
                tts?.setSpeechRate(rate)
            } catch (throwable: Throwable) {
                Log.w(TAG, "setSpeechRate failed", throwable)
            }
        }
    }

    fun setPitch(value: Double) {
        pitch = clamp(value.toFloat(), MIN_PITCH, MAX_PITCH)
        onMain {
            try {
                tts?.setPitch(pitch)
            } catch (throwable: Throwable) {
                Log.w(TAG, "setPitch failed", throwable)
            }
        }
    }

    fun speak(text: String, append: Boolean, promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.reject("TTS_NOT_INITIALIZED", "The engine is not initialised.")
                return@onMain
            }
            if (text.isBlank()) {
                promise.reject("EMPTY_TEXT", "There is no text to speak.")
                return@onMain
            }

            val utteranceId = "u-${System.nanoTime()}"
            val params = Bundle().apply {
                putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, utteranceId)
            }
            val queueMode = if (append) TextToSpeech.QUEUE_ADD else TextToSpeech.QUEUE_FLUSH

            val result = try {
                engine.speak(text, queueMode, params, utteranceId)
            } catch (throwable: Throwable) {
                TextToSpeech.ERROR
            }

            if (result == TextToSpeech.ERROR) {
                promise.reject("TTS_ERROR", "The engine rejected the utterance.")
            } else {
                promise.resolve(null)
            }
        }
    }

    fun previewVoice(voiceName: String, sampleText: String, promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.reject("TTS_NOT_INITIALIZED", "The engine is not initialised.")
                return@onMain
            }

            val voice = voicesOf(engine).firstOrNull { candidate -> candidate.name == voiceName }
            if (voice == null) {
                promise.reject("VOICE_NOT_FOUND", "That voice is no longer available.")
                return@onMain
            }

            // Remember the user's voice only for the first preview in a row.
            if (previewingVoiceName == null) {
                savedVoice = try {
                    engine.voice
                } catch (throwable: Throwable) {
                    null
                }
            }
            previewingVoiceName = voiceName

            try {
                engine.stop()
                engine.setVoice(voice)
            } catch (throwable: Throwable) {
                previewingVoiceName = null
                savedVoice = null
                promise.reject("VOICE_SELECTION_FAILED", throwable.message ?: "Could not select the voice.")
                return@onMain
            }

            val utteranceId = PREVIEW_PREFIX + System.nanoTime()
            val params = Bundle().apply {
                putString(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, utteranceId)
            }
            val text = sampleText.ifBlank { "This is a preview." }

            val result = try {
                engine.speak(text, TextToSpeech.QUEUE_FLUSH, params, utteranceId)
            } catch (throwable: Throwable) {
                TextToSpeech.ERROR
            }

            if (result == TextToSpeech.ERROR) {
                restoreAfterPreview()
                promise.reject("TTS_ERROR", "The engine rejected the preview.")
            } else {
                promise.resolve(null)
            }
        }
    }

    fun stop() {
        stopInternal(notify = true)
    }

    fun restoreDefaults(promise: Promise) {
        onMain {
            val engine = tts
            if (!initialized || engine == null) {
                promise.reject("TTS_NOT_INITIALIZED", "The engine is not initialised.")
                return@onMain
            }

            rate = 1.0f
            pitch = 1.0f

            try {
                engine.stop()
                engine.setSpeechRate(rate)
                engine.setPitch(pitch)

                val defaultVoice = engine.defaultVoice
                if (defaultVoice != null) {
                    engine.setVoice(defaultVoice)
                }
            } catch (throwable: Throwable) {
                Log.w(TAG, "restoreDefaults partially failed", throwable)
            }

            val settings = Arguments.createMap()
            val voice = try {
                engine.voice
            } catch (throwable: Throwable) {
                null
            }
            settings.putString(
                "languageTag",
                voice?.locale?.toLanguageTag()
                    ?: safeDefaultLanguage(engine)?.toLanguageTag()
                    ?: "",
            )
            settings.putString("voiceName", voice?.name ?: "")
            settings.putDouble("rate", rate.toDouble())
            settings.putDouble("pitch", pitch.toDouble())
            promise.resolve(settings)
        }
    }

    fun release() {
        onMain {
            teardown()
            AudioSessionCoordinator.unregisterTextToSpeech()
        }
    }

    // -------------------------------------------------------------- internal

    private fun stopInternal(notify: Boolean) {
        onMain {
            val engine = tts ?: return@onMain
            try {
                engine.stop()
            } catch (throwable: Throwable) {
                Log.w(TAG, "stop failed", throwable)
            }
            if (previewingVoiceName != null) {
                restoreAfterPreview()
            }
            if (notify) {
                val map = Arguments.createMap()
                map.putString("utteranceId", "")
                emitEvent(EVENT_STOPPED, map)
            }
        }
    }

    private fun restoreAfterPreview() {
        val voiceToRestore = savedVoice
        val previousName = previewingVoiceName
        savedVoice = null
        previewingVoiceName = null

        if (voiceToRestore != null) {
            try {
                tts?.setVoice(voiceToRestore)
            } catch (throwable: Throwable) {
                Log.w(TAG, "Could not restore the previous voice", throwable)
            }
        }

        val map = Arguments.createMap()
        map.putString("voiceName", previousName ?: "")
        emitEvent(EVENT_PREVIEW_FINISHED, map)
    }

    private fun teardown() {
        mainHandler.removeCallbacksAndMessages(null)
        initialized = false
        requestedEngine = ""
        previewingVoiceName = null
        savedVoice = null
        enginePackage = ""
        val engine = tts
        tts = null
        if (engine != null) {
            try {
                engine.stop()
                engine.shutdown()
            } catch (throwable: Throwable) {
                Log.w(TAG, "shutdown failed", throwable)
            }
        }
    }

    private fun voicesOf(engine: TextToSpeech): List<Voice> =
        try {
            engine.voices?.toList() ?: emptyList()
        } catch (throwable: Throwable) {
            Log.w(TAG, "getVoices failed", throwable)
            emptyList()
        }

    private fun applyAudioAttributes(engine: TextToSpeech) {
        try {
            val attributes = AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_ASSISTANCE_ACCESSIBILITY)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                .build()
            engine.setAudioAttributes(attributes)
        } catch (throwable: Throwable) {
            Log.w(TAG, "setAudioAttributes failed", throwable)
        }
    }

    private fun stateMap(): WritableMap {
        val engine = tts
        val map = Arguments.createMap()
        map.putBoolean("success", initialized)
        map.putString("engineName", enginePackage)
        map.putString("defaultLanguageTag", safeDefaultLanguage(engine)?.toLanguageTag() ?: "")
        map.putString("defaultVoiceName", safeDefaultVoiceName(engine))
        map.putDouble("rate", rate.toDouble())
        map.putDouble("pitch", pitch.toDouble())
        return map
    }

    private fun safeDefaultLanguage(engine: TextToSpeech?): Locale? =
        try {
            // `defaultLanguage` is deprecated on newer SDKs; the default voice
            // always carries its locale and is the supported source.
            engine?.defaultVoice?.locale
        } catch (throwable: Throwable) {
            null
        }

    private fun safeDefaultVoiceName(engine: TextToSpeech?): String =
        try {
            engine?.defaultVoice?.name ?: ""
        } catch (throwable: Throwable) {
            ""
        }

    private fun emitInitialized(success: Boolean, engineName: String, error: String) {
        val map = Arguments.createMap()
        map.putBoolean("success", success)
        map.putString("engineName", engineName)
        map.putString("error", error)
        emitEvent(EVENT_INITIALIZED, map)
    }

    private fun languageResult(
        success: Boolean,
        code: String,
        languageTag: String,
        voiceName: String,
    ): WritableMap {
        val map = Arguments.createMap()
        map.putBoolean("success", success)
        map.putString("code", code)
        map.putString("languageTag", languageTag)
        map.putString("voiceName", voiceName)
        return map
    }

    private fun voiceResult(success: Boolean, voiceName: String, languageTag: String): WritableMap {
        val map = Arguments.createMap()
        map.putBoolean("success", success)
        map.putString("voiceName", voiceName)
        map.putString("languageTag", languageTag)
        return map
    }

    private val progressListener = object : UtteranceProgressListener() {
        override fun onStart(utteranceId: String?) {
            emitEvent(EVENT_STARTED, utteranceMap(utteranceId))
        }

        override fun onDone(utteranceId: String?) {
            emitEvent(EVENT_COMPLETED, utteranceMap(utteranceId))
            if (utteranceId?.startsWith(PREVIEW_PREFIX) == true) {
                restoreAfterPreview()
            }
        }

        override fun onError(utteranceId: String?) {
            val map = utteranceMap(utteranceId)
            map.putString("code", "TTS_SYNTHESIS_ERROR")
            map.putString("message", "The engine failed to synthesise this utterance.")
            emitEvent(EVENT_ERROR, map)
            if (utteranceId?.startsWith(PREVIEW_PREFIX) == true) {
                restoreAfterPreview()
            }
        }

        override fun onStop(utteranceId: String?, interrupted: Boolean) {
            emitEvent(EVENT_STOPPED, utteranceMap(utteranceId))
            if (utteranceId?.startsWith(PREVIEW_PREFIX) == true) {
                restoreAfterPreview()
            }
        }

        override fun onRangeStart(utteranceId: String?, start: Int, end: Int, frame: Int) {
            val map = utteranceMap(utteranceId)
            map.putInt("start", start)
            map.putInt("end", end)
            emitEvent(EVENT_PROGRESS, map)
        }
    }

    private fun utteranceMap(utteranceId: String?): WritableMap {
        val map = Arguments.createMap()
        map.putString("utteranceId", utteranceId ?: "")
        return map
    }

    private fun onMain(block: () -> Unit) {
        if (Looper.myLooper() == Looper.getMainLooper()) {
            block()
        } else {
            mainHandler.post(block)
        }
    }

    private fun clamp(value: Float, low: Float, high: Float): Float =
        if (value < low) low else if (value > high) high else value

    private fun qualityName(quality: Int): String = when (quality) {
        Voice.QUALITY_VERY_LOW -> "very_low"
        Voice.QUALITY_LOW -> "low"
        Voice.QUALITY_NORMAL -> "normal"
        Voice.QUALITY_HIGH -> "high"
        Voice.QUALITY_VERY_HIGH -> "very_high"
        else -> "unknown"
    }

    private fun latencyName(latency: Int): String = when (latency) {
        Voice.LATENCY_VERY_LOW -> "very_low"
        Voice.LATENCY_LOW -> "low"
        Voice.LATENCY_NORMAL -> "normal"
        Voice.LATENCY_HIGH -> "high"
        Voice.LATENCY_VERY_HIGH -> "very_high"
        else -> "unknown"
    }
}
