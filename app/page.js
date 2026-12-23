import { MapPin, ShieldCheck } from "lucide-react";

export const metadata = {
  title: "PinShare — Consent-Based Location Sharing",
  description:
    "Open a valid personal sharing link to share your current GPS location with explicit browser permission.",
};

export default function HomePage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-white to-teal-50/40 px-4 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white shadow-sm">
          <MapPin className="h-6 w-6 text-teal-400" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          PinShare
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500">
          This page is for consent-based GPS location sharing. If someone sent
          you a location-sharing link, please open that full link directly in
          your browser.
        </p>
        <div className="mt-5 inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1.5 text-xs font-medium text-teal-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          Location is only shared with your permission
        </div>
      </div>
    </main>
  );
}
