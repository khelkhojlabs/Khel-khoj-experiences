# Khel खोज Experiences

Portable, offline-first browser experiences built with native HTML, CSS and JavaScript modules.

## Status
Framework prototype 0.1.0. This is an initial scaffold, not a finished product. Game 01 is currently an integration stub; it does not yet implement the agreed three-life and random-tunnel mechanics.

## Run locally
Serve this directory over HTTP (for example, `python3 -m http.server 8000`) and open `http://localhost:8000`. Visit once online, reload, then test offline.

## Principles
- No required third-party runtime dependencies.
- No accounts, cloud database, analytics or external APIs.
- Local progress only; no cross-device sync.
- Standalone first; WordPress is a publishing surface, not an architectural dependency.
- Do not overwrite the existing WordPress theme or Play page.

## Roadmap
1. Complete framework interfaces and focused tests.
2. Implement and test Game 01 mechanics.
3. Verify touch, mouse, keyboard, accessibility and low-end Android performance.
4. Verify offline installation, cache updates and recovery.
5. Build WordPress integration in a dedicated isolated directory.

Offline use requires one successful online visit first. Browser storage may be cleared or evicted. Service-worker scope and WordPress hosting behaviour must be tested before deployment.