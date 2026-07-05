# YouTube Transcript to JSON Exporter

A minimal web app for exporting YouTube transcripts as clean, structured JSON. Paste a single video URL or bulk-export an entire channel’s regular videos into separate JSON files.

Built with **Next.js**, **TypeScript**, and **Tailwind CSS**.

---

## Features

### Single video mode

- Paste any YouTube video URL (`watch`, `shorts`, `youtu.be`, `embed`, `live`)
- Fetch video title, transcript language, and caption text
- Clean transcript text (removes filler words, sound effects, and caption noise)
- Group captions into readable numbered paragraphs
- Preview JSON in the browser before downloading
- Download a single `.json` file named after the video title

### Channel mode

Switch modes using the **channel.json** button in the top-right corner.

- Paste a YouTube channel URL (`@handle`, `/channel/…`, `/c/…`, `/user/…`)
- Export **one JSON file per regular video** (not a combined file)
- Only includes videos from the channel’s **Videos** tab
- Automatically skips Shorts, live streams, playlists, and unavailable videos
- Choose a folder to save files (Chrome / Edge File System Access API)
- Fallback ZIP download for browsers without folder support
- Live progress: videos found, saved, and skipped
- Duplicate titles get numeric suffixes (`Title.json`, `Title_1.json`, …)

---

## JSON output format

Each exported file uses the same schema:

```json
{
  "title": "Video Title",
  "language": "English",
  "content": [
    { "paragraph": 1, "text": "First paragraph text..." },
    { "paragraph": 2, "text": "Second paragraph text..." }
  ]
}
```

---

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org/) 20 or later
- npm

### Installation

```bash
git clone https://github.com/DevanshThakre07/youtube-transcript-json-exporter.git
cd youtube-transcript-json-exporter
npm install
```

### Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Production

```bash
npm run build
npm start
```

### Lint

```bash
npm run lint
```

---

## Usage

### Export a single video

1. Open the app (single video mode is the default).
2. Paste a YouTube video URL.
3. Click **Generate JSON**.
4. Preview the result, then click **Download JSON**.

### Export a full channel

1. Click **channel.json** in the top-right to switch to channel mode.
2. Paste a channel URL, for example:
   ```
   https://www.youtube.com/@channelname
   ```
3. Click **Download All**.
4. Select a folder when prompted.
5. Wait for processing to finish. JSON files are saved directly into the chosen folder.

To return to single video mode, click **video.json** in the top-right.

---

## How transcripts are processed

1. **Fetch** — Captions and metadata are pulled via [youtube-transcript-plus](https://www.npmjs.com/package/youtube-transcript-plus).
2. **Clean** — HTML entities, `[Music]` tags, filler words (`um`, `uh`), and noisy parentheticals are removed.
3. **Group** — Segments are merged into paragraphs using natural pauses, sentence breaks, and length limits.
4. **Export** — Output is formatted as structured JSON with numbered paragraphs.

---

## API routes

| Route | Method | Description |
|-------|--------|-------------|
| `/api/transcript` | `POST` | Fetch transcript JSON for a single video |
| `/api/channel/videos` | `POST` | List regular videos from a channel URL |

### Example: single video

```bash
curl -X POST http://localhost:3000/api/transcript \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/watch?v=VIDEO_ID"}'
```

### Example: channel video list

```bash
curl -X POST http://localhost:3000/api/channel/videos \
  -H "Content-Type: application/json" \
  -d '{"url":"https://www.youtube.com/@channelname"}'
```

Channel transcript requests pass `"channelMode": true` to skip Shorts (videos ≤ 60 seconds) during export.

---

## Project structure

```
src/
├── app/
│   ├── api/
│   │   ├── transcript/route.ts      # Single video transcript API
│   │   └── channel/videos/route.ts  # Channel video listing API
│   ├── page.tsx
│   └── layout.tsx
├── components/
│   ├── TranscriptExporter.tsx       # Mode switcher wrapper
│   ├── SingleVideoExporter.tsx      # Single video UI
│   └── ChannelExporter.tsx          # Channel bulk export UI
└── lib/
    ├── youtube.ts                   # URL validation, cleaning, paragraph grouping
    ├── youtube-channel.ts           # Channel scraping and video filtering
    └── folder-save.ts               # Folder picker, file writes, ZIP fallback
```

---

## Tech stack

| Layer | Technology |
|-------|------------|
| Framework | [Next.js 16](https://nextjs.org/) (App Router) |
| Language | TypeScript |
| Styling | Tailwind CSS 4 |
| Transcripts | [youtube-transcript-plus](https://www.npmjs.com/package/youtube-transcript-plus) |
| ZIP fallback | [JSZip](https://www.npmjs.com/package/jszip) |

---

## Browser support

| Feature | Chrome / Edge | Firefox / Safari |
|---------|---------------|------------------|
| Single video export | ✅ | ✅ |
| Channel folder save | ✅ | ZIP fallback |
| Channel ZIP fallback | ✅ | ✅ |

Folder selection uses the [File System Access API](https://developer.mozilla.org/en-US/docs/Web/API/File_System_Access_API), which is supported in Chromium-based browsers. Other browsers automatically receive a ZIP download containing all JSON files.

---

## Error handling

The app shows clear messages for common issues:

- Invalid YouTube URL
- Video unavailable, private, or deleted
- No transcript / captions disabled
- YouTube rate limiting
- Folder access denied or cancelled
- No exportable videos found on a channel

During channel export, videos without transcripts or Shorts are **skipped** and processing continues for the rest.

---

## Notes

- This app uses YouTube’s unofficial caption endpoints via `youtube-transcript-plus`. Functionality may break if YouTube changes its internal APIs.
- Large channels can take a while to process because each video is fetched individually.
- Single video mode can export any URL (including Shorts). Channel mode only exports regular long-form videos.

---

## License

Private project. Add a license here if you plan to open-source this repository.
