package com.voiceapp.packages

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider
import com.voiceapp.speech.SpeechToTextModule

/**
 * Registers the speech recognition TurboModule.
 *
 * isTurboModule = true is what makes the New Architecture look the module up in
 * the TurboModule registry instead of building a legacy bridge module.
 */
class SpeechPackage : BaseReactPackage() {

    override fun getModule(
        name: String,
        reactContext: ReactApplicationContext,
    ): NativeModule? =
        if (name == SpeechToTextModule.NAME) SpeechToTextModule(reactContext) else null

    override fun getReactModuleInfoProvider(): ReactModuleInfoProvider =
        ReactModuleInfoProvider {
            mapOf(
                SpeechToTextModule.NAME to ReactModuleInfo(
                    SpeechToTextModule.NAME,
                    SpeechToTextModule::class.java.name,
                    false, // canOverrideExistingModule
                    false, // needsEagerInit
                    false, // isCxxModule
                    true, // isTurboModule
                ),
            )
        }
}
