package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

// snapshotEnv sets a variable for one test and restores whatever the test
// process had before, so the developer's own environment does not leak in.
func snapshotEnv(t *testing.T, key string) {
	t.Helper()
	previous, had := os.LookupEnv(key)
	t.Cleanup(func() {
		if had {
			_ = os.Setenv(key, previous)
			return
		}
		_ = os.Unsetenv(key)
	})
}

func writeEnvFile(t *testing.T, body string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), ".env")
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatalf("write .env: %v", err)
	}
	return path
}

func TestLoadDotEnvReadsValues(t *testing.T) {
	keys := []string{
		"VOICEAPP_TEST_KEY",
		"VOICEAPP_TEST_ADDR",
		"VOICEAPP_TEST_SPACED",
		"VOICEAPP_TEST_SINGLE",
		"VOICEAPP_TEST_EMPTY",
	}
	for _, key := range keys {
		snapshotEnv(t, key)
		_ = os.Unsetenv(key)
	}

	path := writeEnvFile(t, `
# A comment
export VOICEAPP_TEST_ADDR=:9999
VOICEAPP_TEST_KEY="quoted value"
  VOICEAPP_TEST_SPACED  =  value with spaces
VOICEAPP_TEST_SINGLE='single quoted'
VOICEAPP_TEST_EMPTY=
`)

	if err := loadDotEnv(path); err != nil {
		t.Fatalf("loadDotEnv: %v", err)
	}

	cases := map[string]string{
		"VOICEAPP_TEST_KEY":    "quoted value",
		"VOICEAPP_TEST_ADDR":   ":9999",
		"VOICEAPP_TEST_SPACED": "value with spaces",
		"VOICEAPP_TEST_SINGLE": "single quoted",
		"VOICEAPP_TEST_EMPTY":  "",
	}
	for key, want := range cases {
		if got := os.Getenv(key); got != want {
			t.Errorf("%s = %q, want %q", key, got, want)
		}
	}
}

func TestLoadDotEnvKeepsExistingEnvironment(t *testing.T) {
	snapshotEnv(t, "VOICEAPP_TEST_EXISTING")
	if err := os.Setenv("VOICEAPP_TEST_EXISTING", "from-shell"); err != nil {
		t.Fatal(err)
	}

	path := writeEnvFile(t, "VOICEAPP_TEST_EXISTING=from-file\n")
	if err := loadDotEnv(path); err != nil {
		t.Fatalf("loadDotEnv: %v", err)
	}

	if got := os.Getenv("VOICEAPP_TEST_EXISTING"); got != "from-shell" {
		t.Fatalf("existing variable was overwritten: %q", got)
	}
}

func TestLoadDotEnvFillsAnEmptyVariable(t *testing.T) {
	snapshotEnv(t, "VOICEAPP_TEST_EMPTY_ENV")
	if err := os.Setenv("VOICEAPP_TEST_EMPTY_ENV", ""); err != nil {
		t.Fatal(err)
	}

	path := writeEnvFile(t, "VOICEAPP_TEST_EMPTY_ENV=from-file\n")
	if err := loadDotEnv(path); err != nil {
		t.Fatalf("loadDotEnv: %v", err)
	}

	if got := os.Getenv("VOICEAPP_TEST_EMPTY_ENV"); got != "from-file" {
		t.Fatalf("empty variable was not filled: %q", got)
	}
}

func TestLoadDotEnvLastValueWins(t *testing.T) {
	snapshotEnv(t, "VOICEAPP_TEST_DUPLICATE")
	_ = os.Unsetenv("VOICEAPP_TEST_DUPLICATE")

	path := writeEnvFile(t, "VOICEAPP_TEST_DUPLICATE=first\nVOICEAPP_TEST_DUPLICATE=second\n")
	if err := loadDotEnv(path); err != nil {
		t.Fatalf("loadDotEnv: %v", err)
	}

	if got := os.Getenv("VOICEAPP_TEST_DUPLICATE"); got != "second" {
		t.Fatalf("duplicate key = %q, want %q", got, "second")
	}
}

func TestLoadDotEnvMissingFileIsFine(t *testing.T) {
	path := filepath.Join(t.TempDir(), "does-not-exist")
	if err := loadDotEnv(path); err != nil {
		t.Fatalf("missing file returned an error: %v", err)
	}
}

func TestLoadDotEnvRejectsMalformedLine(t *testing.T) {
	path := writeEnvFile(t, "GOOD=value\nNOT_A_PAIR\n")

	err := loadDotEnv(path)
	if err == nil {
		t.Fatal("expected an error for a line without =")
	}
	if !strings.Contains(err.Error(), ":2:") {
		t.Fatalf("error does not name the line: %v", err)
	}
}

func TestLoadDotEnvRejectsEmptyKey(t *testing.T) {
	path := writeEnvFile(t, "=value\n")

	err := loadDotEnv(path)
	if err == nil {
		t.Fatal("expected an error for an empty key")
	}
}

func TestLoadDotEnvHandlesByteOrderMark(t *testing.T) {
	snapshotEnv(t, "VOICEAPP_TEST_BOM")
	_ = os.Unsetenv("VOICEAPP_TEST_BOM")

	path := writeEnvFile(t, "\ufeffVOICEAPP_TEST_BOM=bom\n")
	if err := loadDotEnv(path); err != nil {
		t.Fatalf("loadDotEnv: %v", err)
	}

	if got := os.Getenv("VOICEAPP_TEST_BOM"); got != "bom" {
		t.Fatalf("value after a BOM = %q, want %q", got, "bom")
	}
}
