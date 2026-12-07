package com.voiceapp.packages

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.voiceapp.tts.TextToSpeechModule

/** Registers the text-to-speech TurboModule. */
class TtsPackage : BaseReactPackage() {

    override fun getModule(
        name: String,
        reactContext: ReactApplicationContext,
    ): NativeModule? =
        if (name == TextToSpeechModule.NAME) TextToSpeechModule(reactContext) else null

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
        ReactModuleInfoProvider {
            mapOf(
                TextToSpeechModule.NAME to ReactModuleInfo(
                    TextToSpeechModule.NAME,
                    TextToSpeechModule::class.java.name,
                    false,
                    false,
                    false,
                    true,
                ),
            )
        }
}
