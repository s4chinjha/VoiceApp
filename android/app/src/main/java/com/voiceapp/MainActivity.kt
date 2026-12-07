package com.voiceapp

import android.os.Bundle
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory

class MainActivity : ReactActivity() {

    /** Must match the name in app.json and index.js. */
    override fun getMainComponentName(): String = "VoiceApp"

    /**
     * react-native-screens requirement.
     *
     * Android does not restore View state consistently across Activity
     * restarts. Installing this fragment factory discards restored fragment
     * state so a stale screen cannot crash the app after the Activity is
     * recreated (for example after a configuration change).
     */
    override fun onCreate(savedInstanceState: Bundle?) {
        supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
        super.onCreate(savedInstanceState)
    }

    override fun createReactActivityDelegate(): ReactActivityDelegate =
        DefaultReactActivityDelegate(this, mainComponentName)
}
