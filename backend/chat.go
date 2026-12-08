package main

import (
	"context"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strings"
	"time"
)

const (
	maxRequestBytes = 32 << 10
	generateTimeout = 60 * time.Second
)

// generateFunc is the only thing the handler knows about Gemini. Tests
// substitute a stub, so they never call the real API.
type generateFunc func(ctx context.Context, text, language string) (string, error)

type chatRequest struct {
	Text string `json:"text"`
	// Language is the BCP-47 tag of what the user spoke, e.g. "hi-IN". It is
	// optional; an empty tag lets the model match the text on its own.
	Language string `json:"language"`
}

type chatResponse struct {
	Reply string `json:"reply"`
}

type errorResponse struct {
	Error string `json:"error"`
}

func newMux(generate generateFunc) *http.ServeMux {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte("ok\n"))
	})

	mux.HandleFunc("POST /chat", handleChat(generate))

	return mux
}

func handleChat(generate generateFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		r.Body = http.MaxBytesReader(w, r.Body, maxRequestBytes)

		var req chatRequest
		decoder := json.NewDecoder(r.Body)
		decoder.DisallowUnknownFields()
		if err := decoder.Decode(&req); err != nil {
			var tooLarge *http.MaxBytesError
			if errors.As(err, &tooLarge) {
				writeError(w, http.StatusRequestEntityTooLarge, "request body is too large")
				return
			}
			writeError(w, http.StatusBadRequest, `body must be JSON like {"text":"hello"}`)
			return
		}

		text := strings.TrimSpace(req.Text)
		if text == "" {
			writeError(w, http.StatusBadRequest, "text is required")
			return
		}

		// Longest BCP-47 tag is 35 characters; anything longer is not a
		// language and has no place in the prompt.
		language := strings.TrimSpace(req.Language)
		if len(language) > 35 {
			writeError(w, http.StatusBadRequest, "language must be a short BCP-47 tag")
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), generateTimeout)
		defer cancel()

		reply, err := generate(ctx, text, language)
		if err != nil {
			// Log the detail, return something generic: SDK errors can carry
			// upstream identifiers that the phone does not need.
			log.Printf("generate failed: %v", err)
			writeError(w, http.StatusBadGateway, "the model could not produce a reply")
			return
		}

		writeJSON(w, http.StatusOK, chatResponse{Reply: reply})
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func writeError(w http.ResponseWriter, status int, message string) {
	writeJSON(w, status, errorResponse{Error: message})
}
