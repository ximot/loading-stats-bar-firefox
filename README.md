# Loading Stats Bar

A Firefox/Zen Browser extension that shows a beautiful segmented progress bar with real-time network stats during page loading — inspired by classic Opera browser.

![Firefox](https://img.shields.io/badge/Firefox-58%2B-FF7139?logo=firefox-browser)
![Zen](https://img.shields.io/badge/Zen_Browser-compatible-7C4DFF)
![License](https://img.shields.io/badge/license-MIT-green)

## Features

- **Segmented progress bar** — color-coded by resource type (DOC, CSS, JS, IMG, FONT, XHR, MEDIA, OTHER)
- **Real-time stats** — bytes downloaded, request counts, loading time per category
- **Cache detection** — shows how many resources were served from browser cache
- **Blocked request tracking** — counts requests blocked by tracking protection
- **Detect Live Activity** — keeps bar visible while page actively fetches data (infinite scroll, real-time feeds)
- **Click to dismiss** — click the bar to hide it instantly
- **Post-load updates** — continues counting lazy-loaded resources after page load
- **Animated status icon** — spinner during loading, green checkmark on complete, pulsing red dot for live activity
- **Configurable** — display time, position (top/bottom), size, and more via settings page
- **Shadow DOM isolation** — styles never conflict with page content

## Installation

### Temporary (for testing)
1. Open `about:debugging#/runtime/this-firefox`
2. Click "Load Temporary Add-on..."
3. Select `manifest.json` from this directory

### From Mozilla Addons (AMO)
*Coming soon*

## Settings

Access via `about:addons` → Loading Stats Bar → Preferences

| Setting | Default | Description |
|---------|---------|-------------|
| Display time | 15s | How long bar stays visible after page load |
| Position | Top | Top or bottom of page |
| Size | Normal | Compact (20px), Normal (28px), or Large (36px) |
| Post-load updates | On | Count resources loaded after onload event |
| Show blocked | On | Display tracking-blocked request count |
| Detect Live Activity | Off | Keep bar visible during ongoing XHR/fetch activity |
| Live timeout | 5s | Hide bar after no XHR activity for this duration |

## Resource Type Colors

| Type | Color | Description |
|------|-------|-------------|
| DOC | Blue | HTML documents, iframes |
| CSS | Purple | Stylesheets |
| JS | Yellow | Scripts |
| IMG | Green | Images |
| FONT | Orange | Web fonts |
| XHR | Indigo | XHR/fetch requests |
| MEDIA | Pink | Audio/video |
| OTHER | Gray | WebSocket, ping, beacon, etc. |

## Permissions

- `webRequest` + `webRequestBlocking` — monitor network requests and count bytes
- `tabs` — detect page loading state
- `storage` — persist user settings
- `<all_urls>` — monitor requests on all pages

**This extension does not collect, store, or transmit any user data.** All processing happens locally in the browser.

## License

MIT — see [LICENSE](LICENSE)
