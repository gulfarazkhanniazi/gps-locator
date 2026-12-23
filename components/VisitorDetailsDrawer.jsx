"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
  Monitor,
  Navigation,
  Smartphone,
  Tablet,
  Trash2,
  Wifi,
  X,
} from "lucide-react";
import {
  formatAccuracy,
  formatBrowser,
  formatCoordinate,
  formatDateTime,
  formatOs,
  formatRelativeTime,
  getAccuracyQuality,
} from "@/lib/format";

function DeviceIcon({ type, className }) {
  if (type === "Mobile") return <Smartphone className={className} />;
  if (type === "Tablet") return <Tablet className={className} />;
  return <Monitor className={className} />;
}

export default function VisitorDetailsDrawer({
  submission,
  visitorNumber,
  onClose,
  onDelete,
  deleting = false,
}) {
  const [copiedKey, setCopiedKey] = useState(null);

  if (!submission) return null;

  const hasGps =
    Number.isFinite(submission.latitude) &&
    Number.isFinite(submission.longitude);
  const quality = hasGps ? getAccuracyQuality(submission.accuracy) : null;
  const coordsText = hasGps
    ? `${formatCoordinate(submission.latitude, 6)}, ${formatCoordinate(
        submission.longitude,
        6
      )}`
    : "";
  const osmUrl = hasGps
    ? `https://www.openstreetmap.org/?mlat=${submission.latitude}&mlon=${submission.longitude}#map=17/${submission.latitude}/${submission.longitude}`
    : "";
  const googleMapsUrl = hasGps
    ? `https://www.google.com/maps?q=${submission.latitude},${submission.longitude}`
    : "";
  const rawJson = JSON.stringify(submission, null, 2);

  async function copyValue(key, text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        document.execCommand("copy");
        document.body.removeChild(textarea);
      }
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <div className="fixed inset-0 z-[1000] flex justify-end">
      <div
        className="absolute inset-0 bg-slate-900/30 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-label="Visitor details"
        className="relative z-10 flex h-full w-full max-w-md flex-col bg-white shadow-2xl"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
                {visitorNumber}
              </span>
              <h2 className="text-base font-semibold text-slate-900">
                {submission.linkLabel || `Visitor #${visitorNumber}`}
              </h2>
            </div>
            <p
              suppressHydrationWarning
              className="mt-1 flex items-center gap-1.5 text-xs text-slate-500"
            >
              <Clock className="h-3.5 w-3.5" />
              {formatDateTime(submission.submittedAt)} (
              {formatRelativeTime(submission.submittedAt)})
            </p>
          </div>
          <div className="flex items-center gap-1">
            {onDelete && (
              <button
                type="button"
                disabled={deleting}
                onClick={() => onDelete(submission.id)}
                title="Delete this submission"
                className="rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close visitor details"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
          {/* GPS Coordinates */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-teal-700" />
                GPS Coordinates
              </h3>
              {hasGps && (
                <button
                  type="button"
                  onClick={() => copyValue("coords", coordsText)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
                >
                  {copiedKey === "coords" ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              )}
            </div>

            {!hasGps ? (
              <div className="rounded-lg border border-dashed border-slate-300 bg-white p-3 text-xs leading-relaxed text-slate-600">
                This visitor opened the link (their IP and device info were
                captured automatically), but has not granted browser GPS
                permission yet.
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Latitude
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {formatCoordinate(submission.latitude, 6)}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-2.5">
                    <div className="text-[11px] font-medium text-slate-500">
                      Longitude
                    </div>
                    <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900">
                      {formatCoordinate(submission.longitude, 6)}
                    </div>
                  </div>
                  <div className="col-span-2 flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2.5">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">
                        Accuracy Radius
                      </div>
                      <div className="mt-0.5 flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900">
                          {formatAccuracy(submission.accuracy)}
                        </span>
                        {quality && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              quality.tone === "emerald"
                                ? "bg-emerald-100 text-emerald-800"
                                : quality.tone === "blue"
                                ? "bg-blue-100 text-blue-800"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {quality.label}
                          </span>
                        )}
                      </div>
                    </div>
                    <Navigation className="h-4 w-4 text-blue-600" />
                  </div>
                </div>

                {(submission.altitude !== null ||
                  submission.speed !== null ||
                  submission.heading !== null) && (
                  <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <span className="text-slate-500">Altitude</span>
                      <div className="font-mono font-medium text-slate-800">
                        {submission.altitude !== null
                          ? `${Math.round(submission.altitude)} m`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <span className="text-slate-500">Speed</span>
                      <div className="font-mono font-medium text-slate-800">
                        {submission.speed !== null
                          ? `${submission.speed.toFixed(1)} m/s`
                          : "—"}
                      </div>
                    </div>
                    <div className="rounded-lg border border-slate-200 bg-white p-2">
                      <span className="text-slate-500">Heading</span>
                      <div className="font-mono font-medium text-slate-800">
                        {submission.heading !== null
                          ? `${Math.round(submission.heading)}°`
                          : "—"}
                      </div>
                    </div>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={osmUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition hover:bg-slate-800"
                  >
                    OpenStreetMap
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                  >
                    Google Maps
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </>
            )}
          </section>

          {/* Network & IP */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <Wifi className="h-3.5 w-3.5 text-teal-700" />
              Network &amp; Region
            </h3>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">IP Address</dt>
                <dd className="flex items-center gap-1.5 font-mono text-xs font-semibold text-slate-900">
                  {submission.ipAddress || "Unavailable (local/direct)"}
                  {submission.ipAddress && (
                    <button
                      type="button"
                      onClick={() => copyValue("ip", submission.ipAddress)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      title="Copy IP address"
                    >
                      {copiedKey === "ip" ? (
                        <Check className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                    </button>
                  )}
                </dd>
              </div>
              {submission.connection && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Connection</dt>
                  <dd className="font-mono text-xs text-slate-800">
                    {submission.connection}
                  </dd>
                </div>
              )}
              {submission.timezone && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Timezone</dt>
                  <dd className="text-xs font-medium text-slate-800">
                    {submission.timezone}
                  </dd>
                </div>
              )}
              {submission.language && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Language</dt>
                  <dd className="flex items-center gap-1 text-xs font-medium text-slate-700">
                    <Globe className="h-3.5 w-3.5 text-slate-400" />
                    {submission.language}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* Device, Browser & OS */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <DeviceIcon
                type={submission.device?.type}
                className="h-3.5 w-3.5 text-indigo-600"
              />
              Device &amp; Software
            </h3>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Device</dt>
                <dd className="text-right font-medium text-slate-900">
                  {submission.device?.label || "Unknown"}{" "}
                  <span className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                    {submission.device?.type || "Unknown"}
                  </span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Browser</dt>
                <dd className="text-right font-medium text-slate-900">
                  {formatBrowser(submission.browser)}
                  {submission.browser?.version && (
                    <span className="ml-1 text-xs font-normal text-slate-400">
                      ({submission.browser.version})
                    </span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Operating System</dt>
                <dd className="text-right font-medium text-slate-900">
                  {formatOs(submission.os)}
                </dd>
              </div>
              {submission.platform && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Platform</dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {submission.platform}
                  </dd>
                </div>
              )}
              {submission.screen && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Screen</dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {submission.screen}
                    {submission.pixelRatio ? ` (@${submission.pixelRatio}x)` : ""}
                  </dd>
                </div>
              )}
              {submission.viewport && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Viewport</dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {submission.viewport}
                  </dd>
                </div>
              )}
              {(submission.hardwareConcurrency !== null ||
                submission.deviceMemory !== null ||
                submission.maxTouchPoints !== null) && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Hardware</dt>
                  <dd className="font-mono text-xs text-slate-700">
                    {[
                      submission.hardwareConcurrency !== null
                        ? `${submission.hardwareConcurrency} cores`
                        : null,
                      submission.deviceMemory !== null
                        ? `${submission.deviceMemory} GB RAM`
                        : null,
                      submission.maxTouchPoints !== null
                        ? `${submission.maxTouchPoints} touch`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </dd>
                </div>
              )}
            </dl>
          </section>

          {/* Link & Metadata */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <Link2 className="h-3.5 w-3.5 text-slate-500" />
              Link &amp; Record Details
            </h3>
            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Link Token</dt>
                <dd className="font-mono text-slate-800">{submission.token}</dd>
              </div>
              {submission.linkLabel && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Link Label</dt>
                  <dd className="font-medium text-slate-800">
                    {submission.linkLabel}
                  </dd>
                </div>
              )}
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Submitted (UTC)</dt>
                <dd className="font-mono text-slate-700">
                  {submission.submittedAt}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Record ID</dt>
                <dd className="max-w-[200px] truncate font-mono text-[11px] text-slate-500">
                  {submission.id}
                </dd>
              </div>
            </dl>

            {submission.userAgent && (
              <div className="mt-3">
                <div className="mb-1 text-[11px] font-medium text-slate-500">
                  User Agent
                </div>
                <div className="break-all rounded-lg border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] leading-relaxed text-slate-600">
                  {submission.userAgent}
                </div>
              </div>
            )}
          </section>

          {/* Raw JSON Record */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="mb-2 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <Code2 className="h-3.5 w-3.5 text-slate-500" />
                Raw JSON Record
              </h3>
              <button
                type="button"
                onClick={() => copyValue("rawJson", rawJson)}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-100"
              >
                {copiedKey === "rawJson" ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" />
                    Copy JSON
                  </>
                )}
              </button>
            </div>
            <pre className="max-h-60 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {rawJson}
            </pre>
          </section>
        </div>
      </aside>
    </div>
  );
}
