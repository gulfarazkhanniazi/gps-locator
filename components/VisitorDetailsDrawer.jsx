
"use client";

import { useState } from "react";
import {
  Check,
  Clock,
  Copy,
  ExternalLink,
  Globe,
  Link2,
  MapPin,
  Monitor,
  Navigation,
  Smartphone,
  Tablet,
  X,
  ThumbsUp,
  MessageCircle,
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
}) {
  const [copiedKey, setCopiedKey] = useState(null);

  // Facebook Post States
  const [liked, setLiked] = useState(false);
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState("");
  const [comments, setComments] = useState([]);

  if (!submission) return null;

  const quality = getAccuracyQuality(submission.accuracy);

  const coordsText = `${formatCoordinate(
    submission.latitude,
    6
  )}, ${formatCoordinate(submission.longitude, 6)}`;

  const osmUrl = `https://www.openstreetmap.org/?mlat=${submission.latitude}&mlon=${submission.longitude}#map=17/${submission.latitude}/${submission.longitude}`;

  const googleMapsUrl = `https://www.google.com/maps?q=${submission.latitude},${submission.longitude}`;

  // Copy Value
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

  // Handle Facebook Comment
  function handleComment() {
    if (!comment.trim()) return;

    setComments((prev) => [...prev, comment.trim()]);
    setComment("");
  }

  // Share Visitor Location
  async function handleShareLocation() {
    const shareData = {
      title: "Visitor Location",
      text: `Visitor location: ${coordsText}`,
      url: googleMapsUrl,
    };

    if (navigator.share) {
      try {
        await navigator.share(shareData);
      } catch (error) {
        if (error.name !== "AbortError") {
          await copyValue("location", googleMapsUrl);
        }
      }
    } else {
      await copyValue("location", googleMapsUrl);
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
        {/* Drawer Header */}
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

          <button
            type="button"
            onClick={onClose}
            aria-label="Close visitor details"
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">

          {/* Facebook Style Post */}
          <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

            {/* Post Header */}
            <div className="flex items-center gap-3 p-4">
              <img
                src="https://i.pravatar.cc/150?img=12"
                alt="Profile"
                className="h-11 w-11 rounded-full object-cover"
              />

              <div>
                <h3 className="font-semibold text-gray-900">
                  John Doe
                </h3>

                <p
                  suppressHydrationWarning
                  className="text-xs text-gray-500"
                >
                  {formatRelativeTime(submission.submittedAt)} · Public
                </p>
              </div>
            </div>

            {/* Post Content */}
            <div className="px-4 pb-3">
              <p className="text-sm text-gray-800">
                Enjoying a beautiful day! Sharing some moments with everyone.

                <span className="text-blue-600">
                  {" "}#GoodDay #Memories
                </span>
              </p>
            </div>

            {/* Post Images */}
            <div className="grid grid-cols-2 gap-1">
              <img
                src="https://images.unsplash.com/photo-1500530855697-b586d89ba3ee"
                alt="Post"
                className="h-40 w-full object-cover"
              />

              <img
                src="https://images.unsplash.com/photo-1470770841072-f978cf4d019e"
                alt="Post"
                className="h-40 w-full object-cover"
              />
            </div>

            {/* Reactions */}
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 text-sm text-gray-500">
              <span>👍 ❤️ {liked ? 25 : 24} likes</span>

              <span>
                {comments.length} comments
              </span>
            </div>

            {/* Action Buttons */}
            <div className="grid grid-cols-2 border-b border-gray-200 px-2 py-1">

              {/* Like */}
              <button
                type="button"
                onClick={() => setLiked((prev) => !prev)}
                className={`flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold transition hover:bg-gray-100 ${liked ? "text-blue-600" : "text-gray-600"
                  }`}
              >
                <ThumbsUp className="h-5 w-5" />
                Like
              </button>

              {/* Comment */}
              <button
                type="button"
                onClick={() => setShowComments((prev) => !prev)}
                className="flex items-center justify-center gap-2 rounded-md py-2 text-sm font-semibold text-gray-600 transition hover:bg-gray-100"
              >
                <MessageCircle className="h-5 w-5" />
                Comment
              </button>
            </div>

            {/* Comments */}
            {showComments && (
              <div className="space-y-3 p-4">

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleComment();
                    }}
                    placeholder="Write a comment..."
                    className="min-w-0 flex-1 rounded-full bg-gray-100 px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-blue-400"
                  />

                  <button
                    type="button"
                    onClick={handleComment}
                    className="font-semibold text-blue-600"
                  >
                    Post
                  </button>
                </div>

                {comments.map((item, index) => (
                  <div
                    key={index}
                    className="rounded-xl bg-gray-100 px-4 py-2 text-sm text-gray-800"
                  >
                    {item}
                  </div>
                ))}

              </div>
            )}
          </section>

          {/* Share Location Button */}
          <button
            type="button"
            onClick={handleShareLocation}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:bg-blue-800"
          >
            <MapPin className="h-5 w-5" />

            Share Location
          </button>

          {/* GPS Coordinates */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
                <MapPin className="h-3.5 w-3.5 text-teal-700" />
                GPS Coordinates
              </h3>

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
            </div>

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

                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${quality.tone === "emerald"
                          ? "bg-emerald-100 text-emerald-800"
                          : quality.tone === "blue"
                            ? "bg-blue-100 text-blue-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                    >
                      {quality.label}
                    </span>
                  </div>
                </div>

                <Navigation className="h-4 w-4 text-blue-600" />
              </div>
            </div>

            {/* Additional GPS Information */}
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

            {/* Map Links */}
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
          </section>

          {/* Device, Browser & OS */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <DeviceIcon
                type={submission.device?.type}
                className="h-3.5 w-3.5 text-indigo-600"
              />
              Device & Software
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

              {submission.screen && (
                <div className="flex items-center justify-between gap-4 py-2">
                  <dt className="text-slate-500">Screen</dt>

                  <dd className="font-mono text-xs text-slate-700">
                    {submission.screen}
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

          {/* Link & Metadata */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600">
              <Link2 className="h-3.5 w-3.5 text-slate-500" />
              Link & Record Details
            </h3>

            <dl className="divide-y divide-slate-100 text-xs">
              <div className="flex items-center justify-between gap-4 py-2">
                <dt className="text-slate-500">Link Token</dt>

                <dd className="font-mono text-slate-800">
                  {submission.token}
                </dd>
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
        </div>
      </aside>
    </div>
  );
}
