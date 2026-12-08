# NOCTURNE

> **Nocturne** *(Latin: Eternity)* — Something that exists beyond the limits of time.  
> A private, personalized website created for someone special.

---

## 1. Project Overview & Visual Theme

Nocturne is built with the **Midnight Romance** visual aesthetic:
- **Color Palette**: Deep burgundy (`#32151f`, `#642738`), near-black backgrounds (`#0b080a`, `#171012`), warm ivory typography (`#f5ecdf`, `#f2e8df`), and muted gold/amber accents (`#c6a184`, `#c69a75`).
- **Atmosphere**: Cinematic ambient gradients, subtle celestial/eclipse motifs, elegant serif editorial headers, and micro-interactions.
- **Philosophy**: Pure, quiet elegance. No generic romantic tropes, excessive animations, or loud colors.

The project is structured with pure HTML5, vanilla CSS, and vanilla JavaScript without heavy external libraries or frameworks (no React, Next.js, or TailwindCSS), ensuring fast load times, instant local usability, and long-term maintainability.

---

## 2. Project Folder Structure

```
NOCTURNE/
│
├── index.html              # Main HTML5 entry document (Landing & Dashboard)
├── css/
│   └── style.css           # Core stylesheet (Design tokens, layout, responsive queries)
├── js/
│   ├── config.js           # Central configuration (EmailJS keys, moods, media mappings)
│   ├── tracking.js         # Modular event tracking (Debounced, safe-fallback, anonymous ID)
│   └── main.js             # UI controller (Landing entrance, mood accordion, video frame, toasts)
├── assets/
│   ├── images/             # Backgrounds, posters, and image assets
│   ├── audio/              # Future audio files (Songs, Voice Notes, Sleep recordings)
│   └── videos/             # Future Quran recitation MP4 videos
│
└── README.md               # Complete project documentation and guide
```

---

## 3. How to Run the Website Locally

Nocturne requires **zero complex build steps**. You can run it locally in any of the following ways:

### Option A: Standard npm run dev (Zero Install Required)
In your terminal inside the project directory:
```bash
npm run dev
```
*(Uses Node.js's built-in HTTP server — no `npm install` or external packages required).*

Alternatively, you can run:
```bash
python -m http.server 8080
```
Then visit `http://localhost:8080/` in your browser.

### Option B: VS Code Live Server
1. Open the `Nocturne` directory in Visual Studio Code.
2. Install the **Live Server** extension.
3. Right-click `index.html` and click **"Open with Live Server"**.

### Option C: Direct Browser Opening
Because all scripts and stylesheets use universal browser patterns, you can simply double-click `index.html` or drag it into any modern web browser (Chrome, Safari, Edge, Firefox).

---

## 4. Video Placeholder & Future Video Integration

The preview section contains an **intentional, elegant 16:9 media placeholder** matching the Midnight Romance theme:
- **Small label**: `A MOMENT OF PEACE`
- **Main heading**: `Your peaceful space`
- **Description**: `A little moment to pause, breathe and reconnect.`
- **Central play emblem**: Visually present, non-functional until videos are added.
- **Upper-right metadata area**: Reserved in the layout; no Surah or Ayat information is displayed until exact references are provided alongside future videos.

### When Actual Videos & Quranic References are Provided:
1. Place the provided local `.mp4` video files into `assets/videos/`.
2. Update `js/config.js` with the exact Surah names, Ayat references, and `videoPath`, setting `hasVideo: true`.
3. The video will play **INSIDE THIS EXACT SAME INNER FRAME**, occupying the exact same dimensions and position with native controls, no autoplay, and `playsinline` support.

---

## 5. Auidox Mini Audio Player & Audio Recordings

### A. Auidox for "My Songs"
Auidox is a compact, persistent audio player exclusively built for the **My Songs** section:
- **Persistent Playback**: Audio continues playing uninterrupted while navigating or scrolling through other sections of Nocturne.
- **WhatsApp-Style Timeline**: Tap anywhere on the progress bar to jump, or drag the playhead smoothly forward/backward. Page scrolling on mobile is automatically disabled while dragging (`touch-action: none`).
- **Core Controls**: Play/Pause, Previous track, Next track, continuous current time display, and total audio duration.
- **Responsive Docking**:
  - *Desktop*: Floats centered above the bottom margin.
  - *Mobile*: Docks neatly above the bottom mobile navigation bar without any overlap, respecting iPhone safe areas (`env(safe-area-inset-bottom)`).

### B. Adding Real Songs to "My Songs":
1. Place audio files (e.g. `song1.mp3`, `song2.m4a`) into `assets/audio/`.
2. Open `js/config.js` and register them in `collections.songs.items`:
   ```javascript
   collections: {
     songs: {
       folder: "assets/audio/",
       items: [
         { id: "song-1", title: "First Song Name", file: "song1.mp3" },
         { id: "song-2", title: "Second Song Name", file: "song2.mp3" }
       ]
     }
   }
   ```
3. Auidox will automatically load, calculate durations, and navigate between the tracks.

### C. Voice Notes & Sleep-Time Voice Notes (Separate Scope)
As required, Voice Notes (`#voice`) and Sleep Voice Notes (`#sleep`) currently remain separate from Auidox.

---

## 6. EmailJS — Pending Configuration

> [!NOTE]
> Actual EmailJS integration will be performed in a separate future step.  
> The website is currently wired with a **safe, modular tracking foundation** in `js/tracking.js` and `js/config.js`. Missing EmailJS credentials will **never break, delay, or block** user interactions or page transitions.

### Future Setup Procedure
When ready to connect EmailJS:
1. Create a free account at [EmailJS](https://www.emailjs.com/).
2. Add an Email Service (e.g., Gmail or Outlook) and record your **Service ID**.
3. Create an Email Template and record your **Template ID**.
4. Retrieve your **Public Key** from EmailJS Account Settings > API Keys.
5. In `index.html`, include the official EmailJS browser SDK in the `<head>`:
   ```html
   <script src="https://cdn.jsdelivr.net/npm/@emailjs/browser@4/dist/email.min.js"></script>
   ```
6. In `js/config.js`, enter your credentials:
   ```javascript
   emailjs: {
     publicKey: "YOUR_PUBLIC_KEY",
     serviceId: "YOUR_SERVICE_ID",
     templateId: "YOUR_TEMPLATE_ID",
     debounceMs: 1500
   }
   ```

### Future Events Tracked
The codebase already prepares the following events:
- `website_entry` — Visitor loads the landing page
- `step_inside_clicked` — Visitor clicks "Step inside"
- `mood_selected` — Visitor selects a specific mood
- `song_interaction` — Visitor taps the "My Songs" card
- `voice_note_interaction` — Visitor taps the "Voice Notes" card
- `sleep_interaction` — Visitor taps the "Can't sleep?" card

### Event Payload Structure
Each event captures:
- `event_name` — Event identifier
- `page_section` — Active section
- `timestamp_local` — Human-readable local timestamp
- `timestamp_iso` — Standard ISO 8601 timestamp
- `timezone` — Visitor's local IANA timezone
- `device_id` — Anonymous persistent device identifier stored in `localStorage`
- `viewport` — Browser viewport dimensions (e.g., `390x844`)
- `selected_mood` — Selected mood label (where applicable)
- `media_id` — Associated file or collection identifier

### Security & Privacy Rules
- **No private keys or passwords** in frontend code; only the public key is used.
- **Debounced execution**: rapid successive taps within 1.5 seconds are debounced to prevent spam notifications.
- **Fail-safe**: network drops or API limits fail silently via `try...catch` and log to console without disturbing the visitor.

---

## 7. Responsive Testing & Device Compatibility

The application was tested across a comprehensive suite of viewport resolutions:

| Device Category | Viewport Dimensions | Orientation | Result |
| :--- | :--- | :--- | :--- |
| **Small Smartphone (iPhone SE)** | 320 × 568 | Portrait | Pass (No overflow, touch targets ≥ 48px) |
| **Compact Smartphone** | 360 × 800 | Portrait | Pass (Fluid text, balanced grid) |
| **Standard Smartphone (iPhone X/12/13/14/15)** | 375 × 812 / 390 × 844 | Portrait | Pass (Mobile bottom nav, safe-area padded) |
| **Large Smartphone (iPhone Plus/Max)** | 414 × 896 | Portrait | Pass (Optimal hierarchy) |
| **Tablet Portrait (iPad)** | 768 × 1024 | Portrait | Pass (2-column collection layout) |
| **Tablet Landscape (iPad)** | 1024 × 768 | Landscape | Pass (Clean horizontal spacing) |
| **Laptop / Desktop** | 1366 × 768 | Landscape | Pass (Sticky header, max-width containers) |
| **Full HD Monitor** | 1920 × 1080 | Landscape | Pass (Centered layout, no excessive stretch) |

### Device & Browser Specific Implementations:
1. **iOS Safari**:
   - `viewport-fit=cover` and `env(safe-area-inset-bottom)` prevent bottom home indicator overlapping navigation or footer.
   - `-webkit-backdrop-filter` ensures glassmorphism blur works natively on Safari.
   - `playsinline` and `webkit-playsinline` allow seamless inline video playback without forcing fullscreen mode.
2. **Android Chrome**:
   - Dynamic viewport height support (`100svh` / `100dvh` with `100vh` fallback).
   - High-contrast focus rings and zero tap delays.
3. **Reduced Motion**:
   - Honors `prefers-reduced-motion: reduce` by setting instant transition durations and switching smooth scrolls to instant `auto`.

---

## 8. Summary of Technical Improvements

1. **Modular Architecture**: Separated the single monolithic HTML file into structured, maintainable files (`index.html`, `css/style.css`, `js/config.js`, `js/tracking.js`, `js/main.js`).
2. **Landing Page Mobile Note**: Added visible muted gold asterisks via CSS pseudo-elements (`::before` / `::after`) without duplicating characters in HTML markup, with warm ivory typography and burgundy glow.
3. **Intentional Video Placeholder**: Created a responsive 16:9 media frame styled in burgundy and gold, labeled "A moment of peace", ready for future HTML5 local MP4 video drop-ins.
4. **Navigation Spy Bug Fix**: Corrected original IntersectionObserver logic that observed `#home` (which wrapped the whole page) by introducing dedicated section observing anchors for seamless active nav highlighting.
5. **Mobile Bottom Navigation**: Upgraded mobile navigation to include all 5 sections with touch targets exceeding 44×44px and safe-area padding.
6. **Accessible & Fail-safe**: Full ARIA attributes (`aria-expanded`, `aria-controls`, `aria-pressed`, `role="status"`, `aria-live="polite"`), WCAG AA color contrast, and keyboard focus states.
