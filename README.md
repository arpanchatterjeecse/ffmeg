# MediaFlow — browser-only audio studio

MediaFlow is a static website. Visitors do **not** install Python, FFmpeg, Node.js, a browser extension, or a desktop application. They open the published HTTPS URL in a modern browser.

## What it does

- Saves YouTube video and playlist URLs as references in the Link Manager.
- Accepts audio files selected by the visitor.
- Lets each queued file have its own speed (0.5×–2×).
- Preserves pitch when changing speed with FFmpeg's `atempo` filter.
- Exports MP3 at 128/192/256/320 kbps, individual files and a ZIP.
- Processes one file at a time and removes temporary FFmpeg virtual-filesystem entries after each conversion.
- Processes audio in the browser; there is no audio-upload backend.

## YouTube limitation

A YouTube page URL is not an audio file. The Link Manager only saves and organizes video/playlist references. It does not extract streams, bypass YouTube restrictions, or download audio from YouTube. To convert a track, select an audio file you have lawfully obtained and are authorized to process.

## Publish without installing anything on visitors' devices

A cloud build workflow is included at `.github/workflows/deploy.yml`. It installs pinned project dependencies and copies the pinned single-thread FFmpeg.wasm core into the website's own `public/vendor/ffmpeg/` directory **during the cloud build**. The generated site therefore serves its FFmpeg JavaScript and WebAssembly files from the same origin; it does not fetch executable code from a CDN at runtime.

### GitHub Pages deployment

1. Create a new GitHub repository.
2. Upload the contents of this folder to the repository's `main` branch (keep the `.github/workflows/deploy.yml` file).
3. In the repository, open **Settings → Pages** and set the build/deployment source to **GitHub Actions**.
4. Open the **Actions** tab and wait for **Build and deploy MediaFlow** to complete.
5. Open the published Pages URL shown by the deployment. Visitors only need that URL; no local installation is needed.

Every push to `main` rebuilds and republishes the site. The workflow uses Node.js only on GitHub's hosted build machine, not on visitors' computers.

## Maintainer build (optional)

If a maintainer wants to build locally, install Node.js on the build machine and run `npm install` followed by `npm run build`. The `prebuild` script automatically copies the FFmpeg core files from the pinned npm dependency into `public/vendor/ffmpeg/`; no manual copying is required. The deploy workflow does this automatically in the cloud.

## Memory and browser notes

- Conversion is sequential to reduce peak memory usage.
- The FFmpeg single-thread core is approximately 32 MB and is downloaded from the same website origin when the engine first loads; browser caching can help on later visits.
- Converted output blobs are kept in the tab for individual downloads and ZIP creation. For very large collections, export smaller batches to avoid browser memory pressure.
- Very large input files may exceed practical browser-tab memory limits.
- 320 kbps controls the output encoding rate; it cannot restore detail missing from a low-quality source.

## Security

- Serve the site over HTTPS.
- Keep the FFmpeg core same-origin under `/vendor/ffmpeg/`.
- No user audio is sent to a conversion server.
- The YouTube link manager stores URLs only in the current page session; it does not access YouTube media streams.
- Typography uses system fonts; the app does not request third-party font files.

## Licensing

The FFmpeg core package `@ffmpeg/core@0.12.10` is published as GPL-2.0-or-later; the wrapper and other dependencies have separate licenses. Review and comply with the exact package and FFmpeg build licensing terms before public or commercial distribution. See the official FFmpeg.wasm installation guide and package metadata:

- https://github.com/ffmpegwasm/ffmpeg.wasm
- https://www.npmjs.com/package/@ffmpeg/core
- https://www.npmjs.com/package/@ffmpeg/ffmpeg
