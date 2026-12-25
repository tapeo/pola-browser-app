## Change

Version 1.7.0 (build 1023) and its release notes: protected video, the startup loading and new tab typing fixes, and better password detection.

## Decisions

- 1.7.0, a minor: it adds DRM playback.
- Released on the castLabs `v45.5.0+wvcus` build by the user's choice: its Chromium (156.0.8078.109) is older than the one in 1.6.0 (156.0.8078.159). The release notes say so.
- Built with `pnpm release --local`: the EVS credentials stay on the Mac.
- The Cloud sync notice of 1.5.0 is repeated: the app shows only the notes of the latest version.
- Publish the `pola-web` changelog and DRM FAQ right after the app.
- DRM was never tried on a real Windows PC.

## Files

- `package.json`, `electron-builder.yml`, `changes/2026-12-24_17-00_drm-castlabs/README.md` (modified)
- `release-notes/1.7.0.md` (created)
