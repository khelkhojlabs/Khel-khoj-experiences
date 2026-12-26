# Architecture decisions

- Experiences are independent modules; the framework owns lifecycle and shared services.
- Canvas is optional; DOM and simulation experiences can be added when needed.
- Offline shell uses a service worker; structured progress uses IndexedDB.
- No required third-party runtime libraries, APIs, analytics or cloud storage.
- WordPress is a publishing host, not a runtime dependency.
- Load only the selected experience and release listeners/animation loops when it stops.

## 0.1 scope
One active experience, explicit start, pause on hidden tab, pointer input, local IndexedDB wrapper, basic app-shell cache and standalone HTML entry point.

## Not yet implemented
Complete Game 01 rules (three lives, random tunnels/gaps and momentum preservation); renderer adapters; asset loader; diagnostics; robust cache migration; automated tests; WordPress plugin/shortcode integration.

## WordPress constraint
Service-worker scope is limited to its permitted directory. Deploy only to an isolated path and test registration there. Do not deploy to site root, theme directory or existing Play page. Keep the current Play page intact until acceptance testing passes.