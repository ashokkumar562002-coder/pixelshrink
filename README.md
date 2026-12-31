# PixelShrink

A browser-based image optimization workspace, built for static hosting on GitHub Pages.

**Live site:** https://ashokkumar562002-coder.github.io/pixelshrink/

Developed by [Ashok Sharma](https://ashoksharma.42web.io/), web developer. Visit the portfolio for more projects and contact details.

## Features
- Batch processing, drag and drop, file chooser, clipboard paste, example image.
- Native JPEG, PNG, WebP and browser-dependent AVIF encoding; target KB search with optional downscaling.
- Resize, interactive per-image cropping, rotation, horizontal/vertical flip.
- Original/output preview, actual file sizes, individual downloads and dependency-free ZIP export.
- Responsive dark/light mode, static SEO tool pages, local theme preference and offline application caching.
- Images are not uploaded; original metadata is omitted during re-encoding.

## Run locally
Use Python 3: `python3 -m http.server 8000`, then open http://localhost:8000/. No npm install or backend required.

Run `python3 generate.py` to regenerate HTML pages, sitemap and service worker after changing templates. Source uses standard JavaScript modules. GitHub Pages serves main branch root with .nojekyll. 

## Limitations
Native encoders differ by browser. AVIF output is feature-dependent and unsupported outputs show an error. PNG quality below 100% enables indexed palette optimization (up to 256 colors, including transparency; color precision may be reduced). At 100% the canvas uses truecolor PNG. For unchanged same-format images the original is retained if no smaller result is available; explicit image edits or format changes can increase file size. Exact target KB is best effort. Indexed optimization needs CompressionStream and supports up to 8 megapixels per pass. GIF/animated images become still frames. Canvas color management may differ from original. 50 files, 50 MB per image and 60 megapixel decode limit; large batches use device memory. AI subject segmentation/upscaling, PDF generation, Base64 and paid API are not included. Cancellation stops between files. Per-image crop supports drag-to-select, move, eight resize handles and exact coordinates. Background removal is local, color-based edge flooding with optional manual sampling and preview; best for uniform backgrounds, not AI subject segmentation. Maximum background-removal canvas: 16 megapixels. PNG output defaults to 100% quality to preserve transparency and detail.

## Privacy
No third-party runtime dependencies, analytics or uploads. GitHub hosts the application itself. Original files are never overwritten. Retained originals retain their metadata; use Remove metadata to force re-encoding. Read the privacy page for details.

## Deployment
Enable Pages from main branch / root in GitHub Settings → Pages. GitHub's built-in Pages workflow deploys updates. 

## Design quality workflow

[DESIGN.md](DESIGN.md) defines the product's design system; [AGENTS.md](AGENTS.md) sets project-level frontend rules. Google's DESIGN.md CLI and the original pinned [Design Slop Cop detector](.design-tools/README.md) are development-only tools.

```sh
npm ci --ignore-scripts
npx playwright install chromium --only-shell
npm run design:check
```

Run a single page during iteration with `npm run design:audit -- /resize-image/`. The full audit checks every sitemap page and writes evidence and screenshots to `.design-results/`. A finding exits nonzero for review; the score is heuristic, not a design-quality guarantee. Run functional/browser tests and inspect mobile layouts alongside the detector. GitHub Actions checks the design on pushes and pull requests.
