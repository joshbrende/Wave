# Upload task 5 report

## Status

Implemented and committed audio analysis port, stub adapter, mix-readiness rules, job runner, and claim-verify enqueue.

## Delivered

- Added `AudioAnalysisPort` + `AudioAnalysisResult` with `resolveAudioAnalyzer()` defaulting to `stub`.
- Added `StubAudioAnalysisAdapter` — deterministic LUFS −14, peak −1.5, BPM 120, key `C`, `contentHash` from SHA-256 of object bytes.
- Added `deriveMixReadiness()` with locked constants (LUFS band, true peak, clipping, short-duration rules for full song vs draft).
- Added `AudioAnalysisRunner` — drains oldest pending job every 10s, upserts `TrackAudioProfile`, syncs `Track.durationMs`, sets `possible_match` on hash collision.
- Wired `MediaModule` (`AUDIO_ANALYZER`, `PrismaModule`, exports runner).
- Updated `ClaimsService` to enqueue analysis on verified claim when `objectKey` is present.

## Verification

- `npm test -- test/media/audio-analysis.rules.spec.ts test/media/audio-analysis.runner.spec.ts test/claims/claims.service.spec.ts` — 21 passing.
- `npm run build` — passed.

## Commit

`feat(api): audio analysis stub and job runner`

## Notes

- `AUDIO_ANALYZER=ffmpeg` throws at startup (skeleton deferred per plan).
- Confirm-upload enqueue unchanged (Task 3); claims now uses shared `AudioAnalysisRunner.enqueueForTrack`.
