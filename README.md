# PinShare — GPS Location Sharing App

A simple, self-hosted GPS Location Sharing application built with **Next.js (App Router)**, **JavaScript**, **Tailwind CSS**, **Leaflet + OpenStreetMap**, and permanent local **JSON file storage** (no database required).

GPS coordinates are **only collected after the visitor explicitly clicks to allow browser location access** via the browser's Geolocation API. There are no fake coordinates and no IP-location fallbacks.

## Features

- **Password-Protected Admin Dashboard** (`/`) — protected with HMAC-signed HTTP-only session cookies.
- **Unique Link Generation** — generate and copy unique sharing URLs (`/share/<token>`) with optional labels.
- **Interactive Map** — Leaflet + OpenStreetMap showing all submitted locations as numbered pins with accuracy radius circles, popups, link filtering, and a "Fit all" button.
- **Visitor Details Drawer** — inspect latitude, longitude, accuracy, optional altitude/speed/heading, timestamp, device, browser, operating system, screen size, user agent, and external OpenStreetMap / Google Maps links.
- **Clean Consent-Based Visitor Page** (`/share/[token]`) — explains what is shared, waits for explicit permission, handles denied/unavailable/timeout/HTTPS errors cleanly, and confirms successful submission.
- **Permanent Local JSON Storage** — stores all links and submissions in `data/records.json` using atomic writes and an in-process write queue so previous records are never overwritten or deleted. The file and folder are created automatically on first use.

## Requirements

- **Node.js 20+** (tested with Node 24)
- **npm**

## Installation & Running

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment variables (optional for local testing)**

   Copy `.env.local.example` to `.env.local` if it doesn't already exist:

   ```bash
   cp .env.local.example .env.local
   ```

   Edit `.env.local` to set your own admin password and session secret:

   ```env
   ADMIN_PASSWORD=your-strong-password
   SESSION_SECRET=replace-with-a-long-random-string
   ```

   > Default password if `ADMIN_PASSWORD` is not set: `admin123`.

3. **Run in development mode**

   ```bash
   npm run dev
   ```

   Open [http://localhost:3000](http://localhost:3000) in your browser.

4. **Run in production mode**

   ```bash
   npm run build
   npm start
   ```

## How to Use

1. Open `http://localhost:3000` and sign in with your admin password.
2. Optionally type a label (e.g., `Alex`), then click **Generate Link**.
3. Copy the generated `/share/<token>` URL and send it to someone.
4. When the visitor opens the link and clicks **Allow & Share Location**, their browser asks for GPS permission.
5. After they approve, their latitude, longitude, accuracy, date/time, and device/browser/OS info are appended permanently to `data/records.json`.
6. Return to the dashboard to view every pin on the map and click any pin or visitor card for full details.

## Important Note About HTTPS

Modern browsers only allow `navigator.geolocation` on:
- `http://localhost` (local development/testing)
- **HTTPS** URLs (when sharing links with phones or other devices over the internet)

If you want to send links to someone's phone while running locally, expose your local server over HTTPS using a tunnel tool (such as Cloudflare Tunnel or ngrok).

## Data Storage

All data is saved to:

```text
data/records.json
```

The `data/` directory and `records.json` file are created automatically if they do not exist. Every new link and submission is appended to the existing file atomically so concurrent requests never overwrite previous records.
# gps-locator
