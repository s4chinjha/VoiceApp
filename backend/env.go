package main

import (
	"bufio"
	"fmt"
	"os"
	"strings"
)

// loadDotEnv reads KEY=VALUE lines from path and adds them to the process
// environment.
//
// Rules, kept deliberately small so the file stays obvious:
//   - blank lines and lines starting with # are ignored
//   - an optional "export " prefix is allowed
//   - one pair of matching single or double quotes around a value is removed
//   - a variable that is already set and non-empty wins, so a shell export
//     still overrides the file
//   - a missing file is not an error; the server can run from the real
//     environment alone, as it does in CI
func loadDotEnv(path string) error {
	file, err := os.Open(path)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}
	defer file.Close()

	values := make(map[string]string)
	scanner := bufio.NewScanner(file)
	lineNumber := 0

	for scanner.Scan() {
		lineNumber++
		text := scanner.Text()
		if lineNumber == 1 {
			// Editors on Windows sometimes leave a byte-order mark.
			text = strings.TrimPrefix(text, "\ufeff")
		}

		line := strings.TrimSpace(text)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		line = strings.TrimPrefix(line, "export ")

		key, value, found := strings.Cut(line, "=")
		if !found {
			return fmt.Errorf("%s:%d: expected KEY=VALUE", path, lineNumber)
		}
		key = strings.TrimSpace(key)
		if key == "" {
			return fmt.Errorf("%s:%d: empty key", path, lineNumber)
		}

		// A later line for the same key replaces an earlier one, matching the
		// usual dotenv behaviour.
		values[key] = unquote(strings.TrimSpace(value))
	}
	if err := scanner.Err(); err != nil {
		return err
	}

	for key, value := range values {
		if strings.TrimSpace(os.Getenv(key)) != "" {
			continue
		}
		if err := os.Setenv(key, value); err != nil {
			return fmt.Errorf("%s: %w", key, err)
		}
	}

	return nil
}

func unquote(value string) string {
	if len(value) >= 2 {
		first, last := value[0], value[len(value)-1]
		if (first == '"' && last == '"') || (first == '\'' && last == '\'') {
			return value[1 : len(value)-1]
		}
	}
	return value
}
