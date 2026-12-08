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
	newMux(echoReply).ServeHTTP(rec, req)
	return rec
}

func TestHealthz(t *testing.T) {
	rec := httptest.NewRecorder()
	newMux(echoReply).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/healthz", nil))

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
	newMux(echoReply).ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/chat", nil))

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
	newMux(failing).ServeHTTP(rec, req)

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
	newMux(capture).ServeHTTP(rec, req)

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
	newMux(capture).ServeHTTP(rec, req)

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
