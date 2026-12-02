# Privacy

This project was created as a personal digital gift. It is **not** a visitor-monitoring system.

## What the site does NOT do

- No analytics, tracking pixels, advertising, fingerprinting or third-party scripts.
- No location, camera or microphone access (all disabled by `Permissions-Policy`).
- No database. Nothing a visitor types or selects is stored on the server or in the browser.
- No interaction history is collected, and nothing is used to "learn" about the visitor.

## The password

Sent once over HTTPS to `/api/unlock`, compared in memory, never logged or stored. A random,
meaningless session id inside the signed cookie is used only for in-memory rate limits and to avoid
showing the same AI note twice in one visit; it disappears when the server restarts or the session ends.

## The optional "gece atölyesi" (night lab)

- **Text box:** the sentence is analysed **in the browser** by a small model (ONNX Runtime Web). It is not
  sent anywhere, not stored, and is cleared when the panel closes. The model estimates only the general
  polarity of the *written text* and adjusts lighting; it does not and cannot infer anyone's emotions,
  personality or feelings, and the interface says so.
- **Image picker:** the chosen image is decoded and classified **in the browser** and never uploaded.
- **Preferences:** the light / feel / motif chips are explicit choices that only change visuals.

## AI notes ("bu an için")

If an Anthropic API key is configured, the server asks the model for a short Turkish + Persian note using a
fixed prompt (preserved from V2). The request contains **no visitor data**: no password, no typed text, no
images. Without a key, or if anything goes wrong, an original message from `data/messages.json` is shown.

— Amir
