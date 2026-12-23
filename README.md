# PinShare — GPS Location Sharing App

A simple, self-hosted GPS Location Sharing application built with **Next.js (App Router)**, **JavaScript**, **Tailwind CSS**, **Leaflet + OpenStreetMap**, and permanent local **JSON file storage** (no database required).

GPS coordinates are **only collected after the visitor explicitly clicks to allow browser location access** via the browser's Geolocation API. There are no fake coordinates and no IP-location fallbacks.

## Routes

- **`/`** — Clean public page with no link to the admin dashboard.
- **`/admin`** — Direct admin dashboard (no password) showing the link generator, interactive OpenStreetMap map, all recent locations, and detailed visitor information.
- **`/share/<token>`** — Consent-based GPS sharing page opened by visitors.

## Features

- **Direct Admin Access (`/admin`)** — hidden from `/` and `/share/<token>` (no link anywhere on public pages), opens straight into the dashboard with no login required.
- **Unique Link Generation** — generate and copy unique `/share/<token>` URLs with optional labels.
- **Pinpoint GPS Capture** — uses `navigator.geolocation.watchPosition` with `enableHighAccuracy: true` and `maximumAge: 0` to refine the reading for up to 8 seconds (or stop immediately once accuracy is `<= 20 m`), always saving the sharpest real GPS coordinates collected.
- **Interactive Map** — Leaflet + OpenStreetMap displaying numbered pins, accuracy radius circles, popups, link filtering, and a **Fit all** button.
- **Visitor Details Drawer** — latitude, longitude, accuracy quality badge, optional altitude/speed/heading, timestamp, device, browser, operating system, screen size, language, user agent, and external OpenStreetMap / Google Maps links.
- **Permanent Local JSON Storage** — stores all links and submissions in `data/records.json` using atomic writes and an in-process write queue so previous records are never overwritten or deleted. The folder and file are created automatically if missing.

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

## How to Use

1. Directly open `http://localhost:3000/admin`.
2. Optionally enter a label, then click **Generate Link**.
3. Copy the `/share/<token>` URL and send it to someone.
4. When the visitor opens the link and clicks **Allow & Share Location**, their browser prompts for GPS permission and briefly refines the signal for maximum accuracy.
5. Return to `/admin` to view every pin on the map and click any pin or visitor card for full details.

## Important Note About HTTPS

Modern browsers only allow `navigator.geolocation` on:
- `http://localhost` (local testing)
- **HTTPS** URLs (when sharing links with phones or other devices over the internet)

## Data Storage

On local machines and traditional Node servers, all records are appended permanently to:

```text
data/records.json
```

You can also override the storage directory with the `DATA_DIR` environment variable.

If deployed to a **read-only serverless filesystem** (such as Vercel where `/var/task` is read-only), PinShare automatically falls back to temporary `/tmp/pinshare-data/records.json` storage to avoid `EROFS` crashes and shows a notice on `/admin`. Self-contained links (`ps_...`) keep working across cold instances during testing, though records in `/tmp` are **not permanent** when serverless instances recycle. For permanent cloud storage without a database, deploy to a Node host with a writable disk.
