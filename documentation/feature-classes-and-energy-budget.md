# Experience design: feature classes and energy budget

The experiences should be quiet, direct and lightweight. They should offer a useful interaction, then get out of the participant's way.

## Core interactions

Required for the experience to work:
- Clear entry, action and exit paths.
- Responsive input with consistent pointer coordinates.
- Readable controls and an uncluttered workspace.
- Local-first handling of personal writing and drawings.
- Predictable game rules, collisions and level progression.
- Fast startup on ordinary phones and desktop browsers.

Core behaviour should be reliable before visual embellishment is considered.

## Optional flourishes

Enhancements that are not necessary to complete the interaction. They are included only when they have negligible runtime cost, do not delay the first interaction, and do not make the interface more demanding.

Examples:
- A short CSS opacity transition when the game rules leave the playfield.
- A colour-field drawing mode driven by pointer coordinates.
- A small resting illustration that disappears on first interaction.

Implementation budget:
- Prefer CSS transitions, gradients and one-pass pointer-event calculations.
- Avoid per-frame decorative animation, particle systems, large generated images, WebGL, remote visual assets and extra dependencies.
- Do not add a flourish if it increases initial load time, sustained CPU/GPU work, memory use or input latency in a meaningful way.
- When uncertain, ship the core interaction first and defer the flourish.

## Current decisions

- **Rules fade:** a single CSS opacity/transform transition. It does not run a JavaScript animation loop.
- **Holi finger mode:** an optional colour field built with a CSS conic gradient. Stroke hue and saturation are calculated from each pointer position; no image, shader or continuous renderer is used.
- **Clean expanded workspace:** navigation and editing controls are hidden until the participant contracts the workspace. Only the small floating expand/contract control remains.
