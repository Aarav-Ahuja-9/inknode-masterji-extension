# InkNode × MasterJi

Chrome extension (Manifest V3) connecting **MasterJi** (`masterji.co`) and **InkNode** (`write-inknode.vercel.app` / `inknode.online`).

Import MasterJi blog assignments directly into InkNode as structured drafts (with generated `##` / `###` outline headings and a reference checklist), then auto-fill your published InkNode URLs back into MasterJi's submission modal.

## Features

- **One-click assignment import:** `Import to InkNode` pill next to `Submissions: 0` on every assignment card, plus `Import All to InkNode` in the filter bar (chunked automatically in batches of 12).
- **Live sync badges:** Synced cards switch to `Drafted in InkNode ↗` linking straight to your InkNode draft editor. Deleted drafts on InkNode are automatically reconciled so cards can be re-imported cleanly.
- **Smart URL picker:** Inside MasterJi's submission modal (`Enter blog url`), click **`Get from InkNode`** to search and pick from your published InkNode posts (ranked with a `Best match` badge, showing up to 3 compact results).
- **Instant auth sync:** Automatically detects your InkNode session across tabs with no manual login button needed once signed into InkNode.
- **Clean editorial UI:** Dark monochrome styling matching InkNode, isolated inside Shadow DOM so MasterJi styles never clash.

## Install from Release (Recommended for Users)

1. Download **`inknode-masterji-extension-v1.0.0.zip`** from the [Releases](../../releases) page.
2. Unzip the folder to a permanent location on your computer.
3. Open `chrome://extensions` in Chrome (or any Chromium browser).
4. Enable **Developer mode** (top-right toggle).
5. Click **Load unpacked** and select the unzipped folder containing `manifest.json`.
6. Sign in to [InkNode](https://write-inknode.vercel.app) — the extension connects automatically.

## Build from Source

Requires **Node.js 18+**.

```bash
npm install
npm run build
```

Then open `chrome://extensions` → enable **Developer mode** → **Load unpacked** → select `dist/`.

## Publishing Updates

### Chrome Web Store
1. Bump `"version"` in `manifest.json` (e.g., `"1.0.0"` → `"1.0.1"`).
2. Run `npm run build`.
3. Zip the **contents** of `dist/` (so `manifest.json` is at the zip root).
4. Upload the zip to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).

### GitHub Releases
1. Bump `"version"` in `manifest.json`, commit, and push to `main`.
2. Run `npm run build` and zip `dist/`.
3. Publish a new release with `gh release create v1.0.1 <zip-file> --generate-notes`.

## Project Structure

```text
extension/
├── manifest.json            # Manifest V3 config & host permissions
├── popup.html               # Extension popup entry
├── public/icons/            # InkNode toolbar & store icons (16/32/48/128)
└── src/
    ├── api.ts               # sendMessageSafe wrapper (retries + 12s timeout)
    ├── config.ts            # InkNode & API endpoint defaults
    ├── similarity.ts        # Title/keyword matching for "Best match"
    ├── background/index.ts  # Service worker (cookie sync, retries, broadcasts)
    ├── content/
    │   ├── interceptor.ts   # MAIN-world passive /blogs API cache
    │   ├── masterji.tsx     # Shadow DOM UI injected on masterji.co
    │   └── inknode.ts       # "Queue for Masterji" helper on InkNode
    └── popup/
        ├── App.tsx          # Editorial dark-mode popup
        ├── ErrorBoundary.tsx
        └── popup.css
```
