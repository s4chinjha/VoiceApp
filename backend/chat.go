package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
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

// streamFunc emits the reply in pieces. The handler forwards every piece to
// the phone as a server-sent event before asking for the next one.
type streamFunc func(ctx context.Context, text, language string, emit func(string) error) error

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

// streamEvent is one `data:` payload on the /chat/stream response. Text
// events carry the next piece of the reply; an error event ends the stream
// with a message the phone can show.
type streamEvent struct {
	Text  string `json:"text,omitempty"`
	Error string `json:"error,omitempty"`
}

func newMux(generate generateFunc, stream streamFunc) *http.ServeMux {
	mux := http.NewServeMux()

	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain; charset=utf-8")
		_, _ = w.Write([]byte("ok\n"))
	})

	mux.HandleFunc("POST /chat", handleChat(generate))
	mux.HandleFunc("POST /chat/stream", handleChatStream(stream))

	return mux
}

// decodeChatRequest reads and validates the shared request body. It writes the
// error response itself and reports whether the caller may continue.
func decodeChatRequest(w http.ResponseWriter, r *http.Request) (chatRequest, bool) {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBytes)

	var req chatRequest
	decoder := json.NewDecoder(r.Body)
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&req); err != nil {
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			writeError(w, http.StatusRequestEntityTooLarge, "request body is too large")
			return chatRequest{}, false
		}
		writeError(w, http.StatusBadRequest, `body must be JSON like {"text":"hello"}`)
		return chatRequest{}, false
	}

	req.Text = strings.TrimSpace(req.Text)
	if req.Text == "" {
		writeError(w, http.StatusBadRequest, "text is required")
		return chatRequest{}, false
	}

	// Longest BCP-47 tag is 35 characters; anything longer is not a
	// language and has no place in the prompt.
	req.Language = strings.TrimSpace(req.Language)
	if len(req.Language) > 35 {
		writeError(w, http.StatusBadRequest, "language must be a short BCP-47 tag")
		return chatRequest{}, false
	}

	return req, true
}

func handleChat(generate generateFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		req, ok := decodeChatRequest(w, r)
		if !ok {
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), generateTimeout)
		defer cancel()

		reply, err := generate(ctx, req.Text, req.Language)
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

func handleChatStream(stream streamFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		req, ok := decodeChatRequest(w, r)
		if !ok {
			return
		}

		flusher, ok := w.(http.Flusher)
		if !ok {
			writeError(w, http.StatusInternalServerError, "streaming is not supported")
			return
		}

		ctx, cancel := context.WithTimeout(r.Context(), generateTimeout)
		defer cancel()

		w.Header().Set("Content-Type", "text/event-stream; charset=utf-8")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("X-Accel-Buffering", "no")
		w.WriteHeader(http.StatusOK)

		// A comment opens the stream immediately, before the model produces
		// its first token, so the phone knows the request was accepted.
		_, _ = fmt.Fprint(w, ": stream\n\n")
		flusher.Flush()

		writeEvent := func(event streamEvent) error {
			payload, err := json.Marshal(event)
			if err != nil {
				return err
			}
			if _, err := fmt.Fprintf(w, "data: %s\n\n", payload); err != nil {
				return err
			}
			flusher.Flush()
			return nil
		}

		err := stream(ctx, req.Text, req.Language, func(delta string) error {
			if delta == "" {
				return nil
			}
			return writeEvent(streamEvent{Text: delta})
		})
		if err != nil {
			// The phone hung up, so there is nobody left to read an error.
			if r.Context().Err() != nil {
				return
			}
			log.Printf("stream failed: %v", err)
			// Headers are already sent, so the failure travels as an event.
			_ = writeEvent(streamEvent{Error: "the model could not produce a reply"})
		}

		_, _ = fmt.Fprint(w, "data: [DONE]\n\n")
		flusher.Flush()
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
