# SplatPipe website

Live at **https://sablesync.github.io/splatpipe/** (GitHub Pages, no build step).

| Page | What it is |
|---|---|
| `index.html` | Home: Download button, three steps, latest update, a taste of the gallery |
| `updates.html` | Every version, newest first, with optional video |
| `gallery.html` | Interactive 3D and 4D splats made with SplatPipe |
| `updates.json` | **The only file you edit to post an update** |
| `4dgs/`, `3dgs/` | The gallery player and one folder per splat |
| `videos/` | Update videos (`.mp4`, keep each under 100 MB) |

## Post an update (every release)

1. Build the installer in the app repo (`python tools/build.py`). It makes `dist\SplatPipe-Setup-<version>.exe`.
2. **Releases → Draft a new release** in this repo. Tag `v<version>`, and attach the installer **renamed to
   `SplatPipe-Setup.exe`** (exactly that name; the Download buttons point at `releases/latest/download/SplatPipe-Setup.exe`,
   so they always fetch the newest release). Publish it.
3. Add an entry at the **top** of `updates.json`:

   ```json
   {
     "version": "2.1",
     "date": "2026-12-20",
     "title": "A short headline",
     "notes": ["What changed.", "One line each."],
     "video": "videos/2.1.mp4"
   }
   ```

   `video` is optional. Use `"youtube": "<11-character id>"` instead to embed a YouTube video.
4. Commit and push. The page updates in about a minute, and the Home page version label follows `updates.json` by itself.

## Add to the gallery

Export a finished job with the SplatPipe exporter, pointing it at this folder:
`python web3d.py <job folder> <name> <this repo> --title "..."`. It writes `3dgs/<name>/` and adds the splat to
`3dgs/index.json`; 4D clips go in `4dgs/` with an entry in `4dgs/index.json`. Keep every file under 100 MB.

## Preview locally

```
python -m http.server 8000
```

then open http://localhost:8000.
