# Intro video ("Watch how it works")

Not part of the website. It makes the roughly 80-second video that Directors, admins and the owner open from the
Dashboard. The video itself lives on YouTube (unlisted); the app only knows its id (`src/lib/intro-video.ts`).

How it is made, in order:

1. `script.json` holds the approved script, one line per sentence, with the short label shown on screen.
2. The voice-over is recorded in ElevenLabs (voice Adam, deep male; the Free plan's own voice), one scene at a
   time (the Log scene sentence by sentence), downloaded as MP3 into `build/vo-src/`. `split-vo.mjs` cuts each
   scene into its sentences at the pauses and trims the silence into `build/vo/<scene>-<n>.wav`. `timeline.mjs`
   turns the real lengths into `build/timeline.json`. With no voice files it estimates, so a silent draft can be made.
3. `capture.mjs` opens the built app (`npx vite build` first) in Chrome with a made-up sample team
   (`sample-data.mjs`: invented names, tasks and links; no colleague's real work, no database is contacted:
   the app config is replaced by an empty one inside the browser, so `public/app-config.json` is never touched).
   It performs each scene with a visible cursor, paced to the voice, and records Chrome's screencast to
   `build/clips/<scene>.mp4` plus camera moves to `build/beats.json`.
4. `stage/` is a web page where every frame is a function of time (`window.seek(t)`): the lavender backdrop and
   shapes, the sign-in page as title and closing cards (`signin.css` is a snapshot of its styles), the tilted
   screen card, zooms, spotlights and the labels.
5. `render.mjs` plays the stage frame by frame, encodes `out/intro.mp4` (1080p) with the voice, and writes
   `out/captions.vtt` from the same timeline.

```
cd tools/intro-video && npm install      # Playwright (uses the installed Chrome) and ffmpeg
npm run build --prefix ../..             # the app, into dist/
node split-vo.mjs && node timeline.mjs    # sentences from the recordings, then the timing
node capture.mjs                         # all scenes (or: node capture.mjs dashboard,log)
node render.mjs --at 3,12,30             # check a few frames: build/shots/preview-sheet.jpg
node render.mjs                          # the film: out/intro.mp4 and out/captions.vtt
```

Pin reference: https://in.pinterest.com/pin/1152077148463396779/ (see `design-reference/intro-video-reference.md`).
