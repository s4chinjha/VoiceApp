# Backend

A single Go service that turns a sentence into a Gemini reply. The phone never
holds the API key; it only knows this server's address.

`POST /chat` returns one JSON reply (`{"text":"..."}` in, `{"reply":"..."}` out).
`POST /chat/stream` runs the same request but sends the reply as server-sent
events, so the phone can start speaking before the model has finished. An
optional `language` field (a BCP-47 tag such as `hi-IN`) tells the model which
language the user spoke.

## Requirements

- Go 1.25 or newer (the Gen AI SDK requires it)
- A Gemini API key from <https://aistudio.google.com/apikey>

## Run

```bash
cd backend
cp .env.example .env
# open .env and put the key after GEMINI_API_KEY=
go run .
```

The server loads `.env` from the working directory at startup, so `go run .`
inside `backend/` picks it up automatically. A key exported in the shell wins
over the file, and a missing `.env` is not an error: the server then uses the
real environment only, which is how it runs in CI. `.env` is ignored by git;
`.env.example` is the tracked template.

Supported syntax is deliberately small: `KEY=VALUE` lines, `#` comments, an
optional `export ` prefix, and one pair of matching quotes around a value.
There is no variable expansion and no inline-comment handling.

The server listens on `:8080` and logs the model it is using.

The default `gemini-3.5-flash-lite` is chosen for the voice loop: it answered
quickly and reliably on the free tier where the flagship models returned
`503 UNAVAILABLE` under load. Pick a bigger model with `GEMINI_MODEL` if you
want better answers and do not mind the wait.

Optional environment variables:

| Variable | Default | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | — (required) | Server-side key. Never shipped in the app. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Change if this model is not available on your key. |
| `ADDR` | `:8080` | Listen address. |

## Test it

Health check, no Gemini call:

```bash
curl -s http://localhost:8080/healthz
```

Real request:

```bash
curl -s http://localhost:8080/chat \
  -H 'Content-Type: application/json' \
  -d '{"text":"Say hello in one short sentence."}'
```

Expected:

```json
{"reply":"Hello there!"}
```

With a language hint, the reply should stay in that language:

```bash
curl -s http://localhost:8080/chat \
  -H 'Content-Type: application/json' \
  -d '{"text":"भारत की राजधानी क्या है?","language":"hi-IN"}'
```

```json
{"reply":"भारत की राजधानी नई दिल्ली है।"}
```

`language` is optional and at most 35 characters (the longest BCP-47 tag). An
unknown or missing tag adds no language line to the system prompt, so the model
simply matches the text. The prompt also asks for short, plain sentences because
the answer is read aloud.

Streaming version, one event per piece of text:

```bash
curl -N -s http://localhost:8080/chat/stream \
  -H 'Content-Type: application/json' \
  -d '{"text":"Name three planets in three short sentences."}'
```

Expected shape, with chunks arriving over time:

```text
: stream

data: {"text":"Mars is known as the red planet. "}
data: {"text":"Jupiter is the largest planet in our solar system. "}
data: {"text":"Saturn is famous for its rings."}
data: [DONE]
```

The event stream ends with `data: [DONE]`. If the model fails after the stream
has started, the status is already `200`, so the failure arrives as
`data: {"error":"the model could not produce a reply"}`. A request that fails
validation (empty `text`, bad JSON) still gets a normal `4xx` JSON response
before any events are sent.

Unit tests, no key and no network (23 tests: handlers, request validation,
language forwarding, streaming, prompt text and `.env` parsing):

```bash
cd backend
go test ./...
```

## Reaching it from the phone

- **Physical device over USB:** `http://127.0.0.1:8080` after
  `adb reverse tcp:8080 tcp:8080`. This is what `src/config.ts` uses.
- **Emulator:** `http://10.0.2.2:8080` — `10.0.2.2` is the host machine as seen
  from the Android emulator.
- **Physical device on the same Wi-Fi:** `http://<your-lan-ip>:8080`, for example
  `http://192.168.1.20:8080`.

Debug builds already allow cleartext HTTP (`android/app/src/debug/AndroidManifest.xml`).
Release builds do not, so a release build needs HTTPS.

## Common mistakes

- **`GEMINI_API_KEY is not set`** — neither the environment nor `.env` had it.
  Check that you are in `backend/` (that is where `.env` is read from) and that
  the line is `GEMINI_API_KEY=...` with no spaces around `=`. A `.env` in the
  parent directory is not read.
- **429 or quota errors** — the free tier has per-minute and per-day limits. Wait,
  or set `GEMINI_MODEL` to a model your key can use.
- **503 "experiencing high demand"** — the model itself is overloaded, not your
  code. `gemini-3.5-flash-lite` and `gemini-3.1-flash-lite` were the stable ones
  during testing; switch back to a larger model later.
- **404 "no longer available to new users"** — old model names are retired.
  List what your key can call:
  `curl -s "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000" -H "x-goog-api-key: $GEMINI_API_KEY"`
  and look for `generateContent` in `supportedGenerationMethods`.
- **404 model not found** — the default model name moves over time. Set
  `GEMINI_MODEL` explicitly.
- **`connection refused` from the emulator** — the server is bound to `:8080` but
  not running, or you used `localhost` instead of `10.0.2.2`.
- **Physical device cannot connect** — phone and laptop on different networks, a
  firewall blocking 8080, or the server bound to loopback only.
