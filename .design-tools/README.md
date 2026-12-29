# Pinned Design Slop Cop

The CLI and transitive detector source in `slop-cop/` are unmodified, MIT-licensed files from [AdrianKrebs/design-slop-cop](https://github.com/AdrianKrebs/design-slop-cop) at commit `e2fab6ce71ac5aef06663205d245a5b7ed96da75` (version 0.1.0). Each file was verified against its upstream Git blob SHA. The source is vendored to keep scans reproducible and avoid executing a moving Git branch or an install hook. The original license is included.

The app's pinned dev dependency Playwright 1.59.1 supplies Chromium. The local audit wrapper calls the original `buildDetectorSource` and `analyzePage` functions and does not change detection rules or scoring. It serves only the local PixelShrink pages. It saves JSON and screenshots in the ignored .design-results directory.

Use `npm ci --ignore-scripts` followed by `npx playwright install chromium --only-shell` (or point CHROMIUM_PATH at a compatible trusted Chromium executable), then `npm run design:check`. No runtime website dependency is introduced.
