# SplatPipe website

Live at **https://sablesync.github.io/Splatpipe/** (GitHub Pages, no build step). Pages addresses are case-sensitive, so it
matches the repo name exactly. If you rename the repo, update `BASE`-style links (the canonical and share tags in each page,
and the Download button address) to match.

| Page | What it is |
|---|---|
| `index.html` | Home: hero and Download button, the gallery shelf, three steps, the latest update |
| `gallery.html` | Portrait cards. A card opens that splat full screen (`gallery.html#<name>` links straight to one) |
| `updates.html` | Every version, newest first, with optional video |
| `updates.json` | **The only file you edit to post an update** |
| `4dgs/index.json`, `3dgs/index.json` | **The gallery's contents**: one entry per splat (the cards are built from these) |
| `4dgs/`, `3dgs/` | The splat player and one folder per splat |
| `scripts/gallery.js` | Builds the cards and runs the full-screen viewer |
| `scripts/logo3d.js` | The spinning 3D logo on Home (plain WebGL, no libraries). Drag it to turn it |
| `img/logo3d/` | The logo's three textures (`albedo`, `normal`, `height`). Without WebGL the flat `img/splatpipe-512.png` shows instead |
| `styles/site.css` | All styles. The palette is Aurora (teal, blue, violet on ink navy). Change `--accent`, `--g1`..`--g3` and the tinted backgrounds to recolor it |
| `videos/` | Update videos (`.mp4`, each under 100 MB) |

## Post an update (every release)

1. Build the installer in the app repo (`python tools/build.py`). It makes `dist\SplatPipe-Setup-<version>.exe`.
2. **Releases, then Draft a new release** in this repo. Tag `v<version>`, and attach the installer **renamed to
   `SplatPipe-Setup.exe`** (exactly that name: the Download buttons point at `releases/latest/download/SplatPipe-Setup.exe`,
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
4. Commit and push. The page updates in about a minute, and the version shown on Home follows `updates.json`.

## Add to the gallery

Export a finished job with the SplatPipe exporter, pointing it at this folder:
`python web3d.py <job folder> <name> <this repo> --title "..."`. It writes `3dgs/<name>/` and adds the splat to
`3dgs/index.json`; 4D clips go in `4dgs/` with an entry in `4dgs/index.json`. The new card appears by itself.
A 4D clip also wants two short recordings beside its `scene.json`: `card.mp4` (3:4, loops in its card) and `loop.mp4`
(16:10, loops while the full clip loads). Without them the poster shows. Keep every file under 100 MB. Optional per entry: `"focus": "60% 50%"` picks which part of the picture the portrait
card shows (the first number moves the crop left to right).

## Preview locally

```
python -m http.server 8000
```

then open http://localhost:8000.

## The logo

The 3D logo is baked from the original flat S by a small script that lives outside this repo
(`splatpipe-logo-optionsd	oolsuild3d.py`). Run it to rewrite `img/logo3d/`, `img/splatpipe*.png` and the favicon.
Add `?logoangle=1.2` to the Home address to freeze the logo at an angle (handy for checking a view).
