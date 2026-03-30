# Global Archaeology News Hub

A static archaeology news dashboard that aggregates RSS feeds, supports filtering/sorting, and falls back to bundled mock data when live feeds are unavailable.

## Features

- Live RSS aggregation from multiple archaeology-focused sources.
- Automatic CORS-proxy fallback handled by [`rss.js`](./rss.js).
- Local cache support for faster reloads.
- Filter by source, category, region, and search query.
- Sort by newest, oldest, or search relevance.
- Light and dark theme toggle.
- Optional auto-refresh every 15 minutes.
- Responsive layout for desktop and mobile.

## Project Structure

- [`index.html`](./index.html): page structure and accessibility scaffolding.
- [`styles.css`](./styles.css): complete responsive UI and theme styling.
- [`main.js`](./main.js): UI logic, filtering, rendering, and app state.
- [`rss.js`](./rss.js): feed sources, parsing, fetching, and cache helpers.
- [`data/mock-data.js`](./data/mock-data.js): fallback article dataset.
- [`favicon.svg`](./favicon.svg), [`favicon.ico`](./favicon.ico): site icons.

## Run Locally

You can open `index.html` directly in a browser, or serve the folder with a simple local server:

```powershell
python -m http.server 8000
```

Then open `http://localhost:8000/`.

## Notes

- Some feeds can block direct browser requests. The app tries several public proxy endpoints before falling back to mock data.
- All third-party content remains property of original publishers.
