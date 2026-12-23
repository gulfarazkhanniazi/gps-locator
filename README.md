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

On local machines and traditional Node servers, all records are appended permanently to:

```text
data/records.json
```

You can also set the `DATA_DIR` environment variable to point to any writable directory (for example, a mounted persistent volume).

If deployed to a **read-only serverless filesystem** (such as Vercel where `/var/task` is read-only), PinShare automatically falls back to `/tmp/pinshare-data/records.json` to avoid `EROFS` crashes and displays a notice on `/admin`. Because `/tmp` on serverless platforms is ephemeral, use **Export JSON** / **Import** in `/admin` to back up or restore records across serverless restarts, or deploy to a Node host with a writable disk for permanent `data/records.json` storage.
