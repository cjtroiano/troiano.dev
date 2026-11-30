# Repository instructions

## Gallery and sitemap

During routine site maintenance and before publishing changes to `studies.js`, run `node scripts/sync-studies.mjs --check` from the repository root. Skip it for unrelated edits.

If the check reports stale files, run `node scripts/sync-studies.mjs` and include the generated changes to `index.html` and `sitemap.xml` rather than editing either list by hand. This is a local check: do not install SEO skills or resubmit the sitemap to Google as part of it.
