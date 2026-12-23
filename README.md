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

PinShare automatically selects the best available persistent storage:

1. **MongoDB (`db_url` / `MONGODB_URI`)**
   - When `db_url` (or `MONGODB_URI`, `MONGO_URL`, `DATABASE_URL`) is set in `.env` or Vercel Environment Variables, all links and submissions are saved permanently in MongoDB (`links` and `submissions` collections) and persist across all refreshes and deployments.
2. **Vercel Blob (`BLOB_READ_WRITE_TOKEN`)**
   - Stores `pinshare/records.json` permanently in Vercel Blob.
3. **Local / Writable Node Server (`data/records.json`)**
   - When no cloud storage env var is set and the disk is writable, all records are saved permanently in `data/records.json` (or `DATA_DIR` if set).
