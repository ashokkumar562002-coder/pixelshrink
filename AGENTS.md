# PixelShrink frontend instructions

- Avoid unnecessary secondary labels and descriptions. Let the layout do the explaining.
- Never invent testimonials, logos, user counts or stats.

Use the project's DESIGN.md as the visual source of truth before editing any interface. Build a practical image editing workspace rather than a marketing template. Keep the primary upload, settings, output, comparison and downloads easy to find. Remove decoration without a functional purpose; preserve accessibility labels, honest limits, errors, meaningful help and real file measurements.

Do not add dependencies, install design skills or upgrade the approved tooling without the owner's permission. Use the pinned versions in package-lock.json and .design-tools/slop-cop.

Before calling a page done:
1. Validate DESIGN.md using `npm run design:lint`.
2. Regenerate pages using `python3 generate.py` and run `npm test` and the browser smoke test.
3. Run `npm run design:audit` (all sitemap pages) or `npm run design:audit -- /resize-image/` during iteration. Read the actual evidence in .design-results/audit.json; fix genuine issues and document false positives rather than hiding UI to game the detector.
4. Inspect desktop, tablet and mobile screenshots; test keyboard controls, upload, processing and downloads. A low slop score alone is not proof of quality.
5. Report checks, limitations and any findings that remain. Do not claim an audit passed if it didn't run.
