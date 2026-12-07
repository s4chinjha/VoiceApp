# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified in
# android/app/build.gradle.

# Keep the generated TurboModule specs and our modules if minification is ever
# enabled. The @DoNotStrip annotations on generated specs handle most of this.
-keep class com.voiceapp.specs.** { *; }
-keep class com.voiceapp.speech.** { *; }
-keep class com.voiceapp.tts.** { *; }
