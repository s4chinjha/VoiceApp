package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func echoReply(_ context.Context, text, _ string) (string, error) {
	return "echo: " + text, nil
}

func postChat(t *testing.T, body string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodPost, "/chat", strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	rec := httptest.NewRecorder()
	newMux(echoReply, nil).ServeHTTP(rec, req)
	return rec
}

func TestHealthz(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux(echoReply, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200", rec.Code)
	}
	if got := rec.Body.String(); got != "ok\n" {
		t.Fatalf("body = %q, want %q", got, "ok\n")
	}
}

func TestChatReturnsReply(t *testing.T) {
	rec := postChat(t, `{"text":"  hello  "}`)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body)
	}

	var got chatResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &got); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if got.Reply != "echo: hello" {
		t.Fatalf("reply = %q, want %q", got.Reply, "echo: hello")
	}
}

func TestChatRejectsEmptyText(t *testing.T) {
	rec := postChat(t, `{"text":"   "}`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestChatRejectsBadJSON(t *testing.T) {
	rec := postChat(t, `{"text":`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestChatRejectsUnknownFields(t *testing.T) {
	rec := postChat(t, `{"text":"hi","extra":true}`)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func TestChatRejectsOtherMethods(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux(echoReply, nil).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/chat", nil))

	if rec.Code != http.StatusMethodNotAllowed {
		t.Fatalf("status = %d, want 405", rec.Code)
	}
}

func TestChatReportsUpstreamFailure(t *testing.T) {
	failing := func(context.Context, string, string) (string, error) {
		return "", errors.New("quota exceeded")
	}
	req := httptest.NewRequest(http.MethodPost, "/chat", strings.NewReader(`{"text":"hi"}`))
	rec := httptest.NewRecorder()
	newMux(failing, nil).ServeHTTP(rec, req)

	if rec.Code != http.StatusBadGateway {
		t.Fatalf("status = %d, want 502", rec.Code)
	}
	if strings.Contains(rec.Body.String(), "quota") {
		t.Fatalf("response leaked the upstream error: %s", rec.Body)
	}
}

func TestChatPassesLanguage(t *testing.T) {
	var got string
	capture := func(_ context.Context, _ string, language string) (string, error) {
		got = language
		return "ok", nil
	}

	req := httptest.NewRequest(
		http.MethodPost,
		"/chat",
		strings.NewReader(`{"text":"नमस्ते","language":" hi-IN "}`),
	)
	rec := httptest.NewRecorder()
	newMux(capture, nil).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	if got != "hi-IN" {
		t.Fatalf("language = %q, want %q", got, "hi-IN")
	}
}

func TestChatAcceptsMissingLanguage(t *testing.T) {
	var got string = "unset"
	capture := func(_ context.Context, _ string, language string) (string, error) {
		got = language
		return "ok", nil
	}

	req := httptest.NewRequest(http.MethodPost, "/chat", strings.NewReader(`{"text":"hi"}`))
	rec := httptest.NewRecorder()
	newMux(capture, nil).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	if got != "" {
		t.Fatalf("language = %q, want empty", got)
	}
}

func TestChatRejectsLongLanguage(t *testing.T) {
	body := `{"text":"hi","language":"` + strings.Repeat("x", 36) + `"}`
	rec := postChat(t, body)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}

func streamChunks(_ context.Context, text, language string, emit func(string) error) error {
	if err := emit("Hello"); err != nil {
		return err
	}
	if err := emit(" there. " + language + text); err != nil {
		return err
	}
	return emit("How are you?")
}

func TestChatStreamSendsChunks(t *testing.T) {
	req := httptest.NewRequest(
		http.MethodPost,
		"/chat/stream",
		strings.NewReader(`{"text":"hi","language":"en-IN"}`),
	)
	rec := httptest.NewRecorder()
	newMux(echoReply, streamChunks).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200 (body %s)", rec.Code, rec.Body)
	}
	if got := rec.Header().Get("Content-Type"); !strings.HasPrefix(got, "text/event-stream") {
		t.Fatalf("content type = %q, want text/event-stream", got)
	}

	body := rec.Body.String()
	for _, want := range []string{
		`data: {"text":"Hello"}`,
		`data: {"text":" there. en-INhi"}`,
		`data: {"text":"How are you?"}`,
		"data: [DONE]",
	} {
		if !strings.Contains(body, want) {
			t.Fatalf("body does not contain %q:\n%s", want, body)
		}
	}
	if strings.Contains(body, "[DONE]\n\ndata:") {
		t.Fatalf("DONE is not the last event:\n%s", body)
	}
}

func TestChatStreamReportsUpstreamFailure(t *testing.T) {
	failing := func(_ context.Context, _ string, _ string, emit func(string) error) error {
		if err := emit("A partial answer. "); err != nil {
			return err
		}
		return errors.New("quota exceeded")
	}

	req := httptest.NewRequest(http.MethodPost, "/chat/stream", strings.NewReader(`{"text":"hi"}`))
	rec := httptest.NewRecorder()
	newMux(echoReply, failing).ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("status = %d, want 200; the stream has already started", rec.Code)
	}
	body := rec.Body.String()
	if !strings.Contains(body, `data: {"text":"A partial answer. "}`) {
		t.Fatalf("partial text is missing:\n%s", body)
	}
	if !strings.Contains(body, `data: {"error":"the model could not produce a reply"}`) {
		t.Fatalf("error event is missing:\n%s", body)
	}
	if strings.Contains(body, "quota") {
		t.Fatalf("response leaked the upstream error:\n%s", body)
	}
	if !strings.Contains(body, "data: [DONE]") {
		t.Fatalf("stream did not end with DONE:\n%s", body)
	}
}

func TestChatStreamRejectsEmptyText(t *testing.T) {
	req := httptest.NewRequest(http.MethodPost, "/chat/stream", strings.NewReader(`{"text":"  "}`))
	rec := httptest.NewRecorder()
	newMux(echoReply, streamChunks).ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d, want 400", rec.Code)
	}
}
