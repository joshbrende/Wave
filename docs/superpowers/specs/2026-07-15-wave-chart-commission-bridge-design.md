# Wave Web — Chart → Commission Bridge

**Date:** 2026-07-15  
**Status:** Implemented

## Goal

From Charts, jump into a live Commission Moment (or the desk) when a track is eligible / has a campaign — closing the “heat → culture” loop.

## Behavior

| Track state | CTA |
|-------------|-----|
| Active `voting_open` campaign | **Enter moment** → `/commission/[id]` |
| Eligible / has campaign (not live) | **View campaign** or **Commission desk** |
| Other | No CTA |

## Gaps closed alongside

- Moment Vote/Boost disabled after countdown / status close  
- Playback keeps Nest `sessionId` while playing demo audio (chart events)  
- Badge label: Commission eligible (not false “voting”)  
- Library copy updated for web ballot  
