package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"google.golang.org/genai"
)

// defaultModel is a fast, low-cost model that answered reliably on the free
// tier. The flagship models (gemini-3.8-flash and friends) return 503 under
// load, so they are a poor default for a voice loop.
const defaultModel = "gemini-3.5-flash-lite"

func main() {
	// A key exported in the shell wins over the file, and a missing file is
	// fine, so the server still runs with a real environment only.
	if err := loadDotEnv(".env"); err != nil {
		log.Fatalf("load .env: %v", err)
	}

	apiKey := strings.TrimSpace(os.Getenv("GEMINI_API_KEY"))
	if apiKey == "" {
		log.Fatal("GEMINI_API_KEY is not set; put it in backend/.env or export it")
	}

	model := strings.TrimSpace(os.Getenv("GEMINI_MODEL"))
	if model == "" {
		model = defaultModel
	}

	addr := strings.TrimSpace(os.Getenv("ADDR"))
	if addr == "" {
		addr = ":8080"
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	client, err := genai.NewClient(ctx, &genai.ClientConfig{
		APIKey:  apiKey,
		Backend: genai.BackendGeminiAPI,
	})
	if err != nil {
		log.Fatalf("gemini client: %v", err)
	}

	generate := func(ctx context.Context, text, language string) (string, error) {
		config := &genai.GenerateContentConfig{
			SystemInstruction: genai.NewContentFromText(systemInstruction(language), genai.RoleUser),
		}
		result, err := client.Models.GenerateContent(ctx, model, genai.Text(text), config)
		if err != nil {
			return "", err
		}
		reply := strings.TrimSpace(result.Text())
		if reply == "" {
			return "", errors.New("model returned an empty reply")
		}
		return reply, nil
	}

	// The same request as `generate`, but every response chunk is handed to
	// the handler as soon as it arrives so the phone can start speaking.
	generateStream := func(
		ctx context.Context,
		text, language string,
		emit func(string) error,
	) error {
		config := &genai.GenerateContentConfig{
			SystemInstruction: genai.NewContentFromText(systemInstruction(language), genai.RoleUser),
		}
		for result, err := range client.Models.GenerateContentStream(
			ctx, model, genai.Text(text), config,
		) {
			if err != nil {
				return err
			}
			if delta := result.Text(); delta != "" {
				if err := emit(delta); err != nil {
					return err
				}
			}
		}
		return nil
	}

	server := &http.Server{
		Addr:              addr,
		Handler:           newMux(generate, generateStream),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      90 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Printf("listening on %s (model %s)", addr, model)
		if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server: %v", err)
		}
	}()

	<-ctx.Done()

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := server.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown: %v", err)
	}
}
