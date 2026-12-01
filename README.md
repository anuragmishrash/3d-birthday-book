# Digital Birthday Book (3D WebGL Gift)

An interactive, real-time 3D digital birthday book built with **Three.js** and **Vite**.

## Features
- **3D Hardcover Book**: Burgundy leather with procedural bump/grain, embossed gold-foil cover (`Playfair Display` italic + `Caveat` handwriting), curved spine, stacked page-block edges, and a silk ribbon bookmark.
- **Realistic Paper Page Flipping**: Real-time vertex-deformed paper bending, moving soft shadow on underlying pages, damped overshoot, plus support for corner-dragging, swipes, taps, and keyboard arrows.
- **Pop-up Floating Treats**: Each item image loads from `/public/images/`, automatically converts opaque JPEGs into rounded die-cut stickers with a soft drop shadow, pops onto the page, and reacts to mouse/gyroscope tilt.
- **Magical Stage**: Midnight-plum sky dome, warm key + rose rim lighting, glowing halo, GPU fireflies & hearts, subtle `UnrealBloomPass` (automatically disabled on low-end devices).
- **Interactive Surprises**:
  - Optional birthday date lock screen (`ENABLE_LOCK_SCREEN`)
  - Typed-out first page message
  - Golden Treat Voucher page (`ENABLE_VOUCHER_PAGE`)
  - Interactive gold-foil Scratch Card (`ENABLE_SCRATCH_CARD`)
  - Polaroid Photo Pages (`ENABLE_PHOTO_PAGES`)
  - Hidden Easter Egg when tapping a specific treat (`EASTER_EGG`)
  - 3D Birthday Cake finale with flickering candle (tap or blow into mic to extinguish + heart fireworks!)
- **Graceful Fallbacks**: Adaptive GPU tiering, `prefers-reduced-motion` support, and a 2D interactive flipbook fallback if WebGL is unavailable.

---

## Where to Edit Text & Settings

Open **`config.js`** in the project root:
- `NAME`: Her name (shown on the cover, intro, and finale)
- `FROM`: Your name (shown on voucher & finale note)
- `DATE` / `BIRTHDAY_DISPLAY`: Birthday date (used for display & optional lock screen)
- `MESSAGE`: First page typed-out letter
- `PAGES`: Array of `{ image, topText, bottomText }`
- Feature flags: `ENABLE_LOCK_SCREEN`, `ENABLE_VOUCHER_PAGE`, `ENABLE_SCRATCH_CARD`, `ENABLE_PHOTO_PAGES`, `EASTER_EGG`

## Where to Drop Images

Place all item images inside **`public/images/`**:
- `dairy-milk.jpeg`
- `kitkat.jpeg`
- `gems.jpeg`
- `5star.jpeg`
- `dark-fantasy.jpeg`
- `orbit.jpeg`
- `good-day.jpeg`
- `kinder-joy.jpeg`
- `fuse.jpeg`
- `crispello.jpeg`
- `center-fresh.jpeg`
- `mentos.jpeg`
- `perk-plus.jpeg`

*(Both `.jpeg` and `.png` work automatically; transparent PNGs preserve alpha, and opaque JPEGs are automatically masked into rounded stickers.)*

If enabling `ENABLE_PHOTO_PAGES`, place your personal photos in `public/images/photos/`.

---

## Gift & Vintage Turntable Section

After the book closes, a gold-wrapped gift box opens into a 3D vintage turntable that plays your song before transitioning to the final typographic heart animation.

- **Music file:** Place your `.mp3` at `public/images/gift.mp3` (or `public/audio/gift.mp3`) and set `audio.src` in `config.js`.
- **Customize label & sleeve:** Edit `gift` (`fromName`, `forName`, `giftTag`, `sleeveMessage`, `closingLine`), `audio` (`title`, `artist`, `volume`, `crackleEnabled`, `crackleVolume`), and `turntable` (`rpm`, `woodTexture`, `labelColor`, `showDust`, `lite`) in `config.js`.
- **Quick test URL:** Open `http://localhost:5173/?gift=1` to skip straight to the Gift & Turntable section.

### Gift & Turntable Test Checklist
- [ ] Book closing: "Close the book" closes the cover with a soft thud and dims the light
- [ ] Gift opening: Gold box floats with tag, ribbon unties, lid lifts, sleeve rises
- [ ] Record landing: Vinyl glides onto platter with bounce and tick
- [ ] Spin-up: Platter accelerates smoothly to 33 1/3 RPM
- [ ] Needle drop: Tonearm swings over outer groove and drops with thump + crackle
- [ ] Music start: Song fades in ~350ms after needle drop
- [ ] Tonearm drift: Arm moves inward in sync with song progress
- [ ] Pause / Resume: Arm lifts & platter decelerates on pause; resumes at exact position
- [ ] Scrubbing: Dragging tonearm seeks audio with crackle
- [ ] Song end: Arm returns to rest, closing line & "Play again" appear; "Close" launches the Heart finale
- [ ] Missing audio fallback: Shows `"The music is on its way..."` without errors
- [ ] Mobile portrait & landscape framing

---

## Mobile Performance & Debug Overlay (`?debug=1`)

Add `?debug=1` to any URL (e.g. `http://localhost:5173/?debug=1` or `http://localhost:5173/?gift=1&debug=1`) to show the live HUD with **Quality Tier**, **DPR**, **FPS / frame time**, **Draw Calls**, **Triangles**, and **Texture / Geometry counts**.

### Optimization Summary (Before → After)
| Metric | Before | After (Mobile `medium` / `low`) |
| --- | --- | --- |
| Cake & stage draw calls | ~145+ calls | < 35 calls (`InstancedMesh` for studs, pearls, drips, rosettes, swags) |
| Initial page textures loaded | All 19 pages synchronously | First 3 pages only; rest streamed across idle frames |
| Real-time shadow pass | Enabled on all devices | Disabled on `medium`/`low` (soft contact shadow quads) |
| Postprocessing bloom | Enabled on `mid` & `high` | `high` desktop only; additive halo sprite on mobile |
| Paper grain generation | 3,200 `fillRect` calls/page | Pre-cached `256x256` `CanvasPattern` |
| ASCII reveal `shadowBlur` | Enabled on all devices | Desktop only (eliminates >50ms mobile 2D canvas stalls) |
| Audio analyser polling | Every frame (60–120 Hz) | Throttled to 30 Hz max; disabled on `low` tier |

### Mobile QA Checklist
- [ ] Page flips smooth at 60fps in portrait & landscape (`?debug=1`)
- [ ] Gift box opening, vinyl landing, spin-up & needle drop
- [ ] Music playback, pause/resume, tonearm scrub & volume control
- [ ] Orientation change mid-experience preserves page & audio position
- [ ] Backgrounding tab pauses audio & rendering; returning resumes cleanly
- [ ] Works in Safari iOS, Chrome Android, and in-app webviews (Instagram/WhatsApp)

---

## Local Development & Deployment

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Build static site for Vercel / Netlify
npm run build
```

Deploy the `dist/` folder to **Vercel** or **Netlify** (or connect the repo directly with build command `npm run build` and output directory `dist`).
