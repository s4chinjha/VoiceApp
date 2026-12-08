package main

import "strings"

// systemInstruction is sent with every request. The reply is read aloud on a
// phone, so it has to be plain prose in the language the user spoke.
func systemInstruction(languageTag string) string {
	instruction := "You are a voice assistant in a phone app. Your answer is read aloud. " +
		"Write plain sentences: no markdown, no lists, no emoji, no code. " +
		"Keep it to one or two short sentences unless the user asks for detail. " +
		"Reply in the language the user spoke. If they mix Hindi and English, reply in the same mix."

	if name := languageName(languageTag); name != "" {
		instruction += " The user is currently speaking " + name +
			"; keep your reply in that language even when their sentence is short."
	}

	return instruction
}

// languageName maps the base of a BCP-47 tag to the name used in the prompt.
// Unknown languages add nothing, so the model simply matches the text.
func languageName(tag string) string {
	base := strings.ToLower(strings.TrimSpace(tag))
	if index := strings.IndexAny(base, "-_"); index >= 0 {
		base = base[:index]
	}
	switch base {
	case "hi":
		return "Hindi"
	case "en":
		return "English"
	default:
		return ""
	}
}
