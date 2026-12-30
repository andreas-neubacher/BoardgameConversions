# Agent instructions

- After every major change, commit and push directly to `main` (no feature branches or pull requests).
- Run `node --test game.test.cjs` before pushing.
- The game is a single standalone `index.html`; after each change, serve it locally (e.g. `python -m http.server 8765 --bind 127.0.0.1`) for preview.
