# PinShare — GPS Location Sharing App

A simple, self-hosted GPS Location Sharing application built with **Next.js (App Router)**, **JavaScript**, **Tailwind CSS**, **Leaflet + OpenStreetMap**, and local **JSON file storage** (no database required).

GPS coordinates are **only collected after the visitor explicitly clicks to allow browser location access** via the browser's Geolocation API. There are no fake coordinates and no IP-location fallbacks.

## Routes

- **`/`** — Public page with no link to the admin dashboard.
- **`/admin`** — Direct admin dashboard showing the link generator, interactive OpenStreetMap map, all recent locations, visitor device/IP details, **Raw JSON** viewer, export/import JSON, and delete/reset controls.
- **`/share/<token>`** — Consent-based GPS sharing page opened by visitors.

## Features

- **Unique Link Generation** — generate and copy unique `/share/<token>` URLs with optional labels.
- **Pinpoint GPS Capture** — uses `navigator.geolocation.watchPosition` with `enableHighAccuracy: true` and `maximumAge: 0` to refine the reading for up to 8 seconds (or stop immediately once accuracy is `<= 20 m`), saving the sharpest real GPS coordinates collected.
- **Full Visitor Metadata in JSON** — stores latitude, longitude, accuracy, altitude/speed/heading, timestamps, IP address (from proxy headers), device, browser, OS, platform, screen/viewport/pixelRatio, CPU cores, memory, touch points, connection type, timezone, language, and user agent.
- **Interactive Map** — Leaflet + OpenStreetMap displaying numbered pins, accuracy radius circles, popups, link filtering, and a **Fit all** button.
- **Raw JSON & Data Management** — inspect the full `records.json` payload directly in `/admin`, copy/download/import JSON backups, delete individual links or submissions, or reset all data.

## Installation & Running

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Run in development mode**

   ```bash
   npm run dev
   ```

   - Public page: [http://localhost:3000](http://localhost:3000)
   - Admin dashboard (open directly): [http://localhost:3000/admin](http://localhost:3000/admin)

3. **Run in production mode**

   ```bash
   npm run build
   npm start
   ```

## Data Storage & Persistence

PinShare supports two permanent JSON storage modes automatically:

1. **Local / Writable Node Server (`data/records.json`)**
   - When running locally (`npm run dev` / `npm start`) or on a server with a writable disk, all links and submissions are saved permanently in `data/records.json` (or `DATA_DIR` if set).
2. **Vercel (`Vercel Blob` — `pinshare/records.json`)**
   - Because Vercel's serverless filesystem (`/var/task`) is read-only, enable permanent JSON storage on Vercel by connecting a **Vercel Blob** store:
     1. Open your project in the **Vercel Dashboard**.
     2. Go to **Storage → Create Database → Blob** (Private or Public).
     3. Connect it to your project (this automatically sets `BLOB_READ_WRITE_TOKEN`).
     4. **Redeploy** the project.
   - Once `BLOB_READ_WRITE_TOKEN` is set, every link, GPS coordinate, IP address, and device record is stored permanently in `pinshare/records.json` inside Vercel Blob and persists across all refreshes and deployments.

If neither a writable disk nor `BLOB_READ_WRITE_TOKEN` is available, PinShare falls back to `/tmp/pinshare-data/records.json` and displays a warning banner on `/admin`.
