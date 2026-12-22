# Security Summary

Before going live, Fuseword's server, real-time multiplayer transport, database rules, static asset exposure, and dependency licenses were reviewed and tightened.

## Safeguards Added & Verified

- **Restricted real-time origin checks (`server.ts`)**: Replaced open Socket.IO CORS (`origin: true`) with an explicit allow-list (`Host` match, optional `ALLOWED_ORIGINS` env var, and `localhost`/`127.0.0.1` in local dev only).
- **WebSocket payload size cap (`server.ts`)**: Added `maxHttpBufferSize: 64 * 1024` so oversized messages cannot exhaust server memory.
- **HTTP security headers (`server.ts`)**: Added `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, and production `Strict-Transport-Security`. Disabled `X-Powered-By`. (`X-Frame-Options` is intentionally omitted so embedded previews continue to load.)
- **Per-IP API rate limiting (`server.ts`)**: Applied token-bucket rate limiting with automatic stale-entry cleanup to `/api/practice/syllable`, `/api/practice/verify`, `/api/username/check`, and `/api/username/claim`.
- **Blocked internal asset dumps (`server.ts`)**: Added middleware before static file serving that returns `404` for `/assets/aistudio/*.txt`, `/assets/aistudio/*.html`, and `fuseword_bundle_*` so uploaded development bundles are never exposed publicly.
- **Firestore access rules (`firestore.rules`)**: Verified default-deny rules, email-verification gating, owner-only user documents, strict field allow-lists, monotonic score checks, and admin-restricted feedback moderation.
- **Dependency health check**: Ran `bun audit` across 518 packages with **0 vulnerabilities found**.

## Pre-Launch Checklist (Manual)

- Remove unused development uploads inside `public/assets/aistudio/` (especially `fuseword_bundle_395d1e98.txt`, 2.0 MB) before publishing so they are not shipped in your production build output.
- Set `ALLOWED_ORIGINS` in your production environment if your frontend and server are hosted on separate domains.

## Copyright & License Attribution

- **Dictionary**: `an-array-of-english-words` (MIT License).
- **Avatars**: `@dicebear/collection` — includes `adventurer` and `botttsNeutral` (CC BY 4.0, attribution required) alongside CC0 styles (`lorelei`, `pixelArt`, `notionists`, `thumbs`). Attribution is displayed in the homepage footer.
- **Fonts**: `Bricolage Grotesque`, `Plus Jakarta Sans`, and `IBM Plex Mono` (SIL Open Font License).
- **Core libraries**: `three` (MIT), `gsap` (Standard Free License), `lucide-react` (ISC), `firebase` (Apache-2.0), `socket.io` (MIT), `express` (MIT), `howler` (MIT), `tone` (MIT).
- **Sound effects**: Procedural Web Audio API synthesis in `src/lib/sounds.ts`.

## PoC Verification

| Check | Result |
| --- | --- |
| `bun audit` (518 packages) | 0 vulnerabilities |
| Unallowed cross-origin Socket.IO request | Rejected by `allowRequest` origin check |
| Direct GET `/assets/aistudio/fuseword_bundle_395d1e98.txt` | Blocked with HTTP `404` |
| Oversized Socket.IO frame (>64 KB) | Rejected by `maxHttpBufferSize` |
| Burst requests to `/api/practice/*` and `/api/username/*` | Throttled with HTTP `429` |
| Firestore rules & field allow-lists | Verified default-deny + owner/admin checks |
| Build & static lint verification | Run `compile_applet` and `lint_applet` |

## Summary of Changes

- Removed the Export screenshots tool and all preset/demo friends so the Profile and Invite flows start empty and rely strictly on live player data.
- Enhanced Lobby surfaces, borders, code box, ready rows, and primary/ready buttons to adapt cleanly across all five themes.
- Fixed `LiquidPlayButton` theme synchronization and WCAG luminance contrast so `"Play"` text and water physics stay legible on bright accents (such as Obsidian Gold and Crimson Paper).
- Moved the live match `Round` indicator into the top-center of the left game arena panel so it stays centered as the sidebar splitter is resized.
- Added an Invite/Share icon button to the left of the Leave button in the game footer, opening `ShareRoomModal`.
- Rebuilt the homepage with an interactive theme-synced Three.js 3D centerpiece (`HeroFuseScene`), GSAP + ScrollTrigger scroll animations, and a quiet copyright & license attribution footer.
