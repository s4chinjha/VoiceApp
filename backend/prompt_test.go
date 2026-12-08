package main

import (
	"strings"
	"testing"
)

func TestLanguageName(t *testing.T) {
	cases := map[string]string{
		"hi-IN":    "Hindi",
		"hi":       "Hindi",
		"HI-in":    "Hindi",
		"hi_IN":    "Hindi",
		"en-IN":    "English",
		"en":       "English",
		"en-US":    "English",
		"":         "",
		"ta-IN":    "",
		"not a bf": "",
	}

	for tag, want := range cases {
		if got := languageName(tag); got != want {
			t.Errorf("languageName(%q) = %q, want %q", tag, got, want)
		}
	}
}

func TestSystemInstruction(t *testing.T) {
	base := systemInstruction("")
	if !strings.Contains(base, "read aloud") {
		t.Fatalf("instruction does not mention reading aloud: %q", base)
	}
	if strings.Contains(base, "currently speaking") {
		t.Fatalf("instruction names a language without a tag: %q", base)
	}

	hindi := systemInstruction("hi-IN")
	if !strings.Contains(hindi, "Hindi") {
		t.Fatalf("Hindi tag not mentioned: %q", hindi)
	}
	if !strings.Contains(hindi, "same mix") {
		t.Fatalf("mixing rule missing: %q", hindi)
	}

	unknown := systemInstruction("ta-IN")
	if strings.Contains(unknown, "currently speaking") {
		t.Fatalf("unknown language added a hint: %q", unknown)
	}
}
