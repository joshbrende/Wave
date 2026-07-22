# Wave Web — Real Playback (v1)

**Date:** 2026-07-15  
**Status:** Implemented  
**Choices:** Nest sessions (A) + demo fallback (C)

## Goal

Pressing play on Wave web starts `<audio>` playback. Prefer Nest `POST /v1/playback/sessions` when signed in; fall back to a public demo MP3 when the signed URL is unplayable (`memory://` local storage) or the user is signed out.

## Flow

```text
playTrack(track)
  → POST /api/playback/sessions { trackId }  (Next → Nest Bearer)
  → if signedUrl is http(s) → use it
  → else / on 401/error → NEXT_PUBLIC_DEMO_AUDIO_URL or default sample
  → HTMLAudioElement.play()
  → optional POST /api/playback/events for progress (signed-in + real session only)
```

## Gaps closed

- PlayerProvider was UI-only (no audio)
- In-memory object storage returns `memory://` URLs browsers cannot play
- Playback Nest routes require Clerk — guests get demo audio without session

## Out of scope

HLS.js, queue/next-previous album, offline downloads.
