"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  MapPin,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Tablet,
  Users,
} from "lucide-react";
import VisitorDetailsDrawer from "@/components/VisitorDetailsDrawer";
import {
  formatAccuracy,
  formatBrowser,
  formatCoordinate,
  formatDateTime,
  formatOs,
  formatRelativeTime,
  getAccuracyQuality,
} from "@/lib/format";

const LocationMap = dynamic(() => import("@/components/LocationMap"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[420px] sm:h-[480px] lg:h-[540px] w-full items-center justify-center rounded-xl border border-slate-200 bg-slate-100 text-sm text-slate-500">
      Loading interactive map...
    </div>
  ),
});

function DeviceBadgeIcon({ type }) {
  if (type === "Mobile") return <Smartphone className="h-3.5 w-3.5" />;
  if (type === "Tablet") return <Tablet className="h-3.5 w-3.5" />;
  return <Monitor className="h-3.5 w-3.5" />;
}

export default function AdminDashboard({
  initialLinks,
  initialSubmissions,
  initialStorage = null,
  initialError = "",
}) {
  const [links, setLinks] = useState(initialLinks || []);
  const [submissions, setSubmissions] = useState(initialSubmissions || []);
  const [storageInfo, setStorageInfo] = useState(initialStorage || null);
  const [label, setLabel] = useState("");
  const [generating, setGenerating] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(initialError || "");
  const [latestGenerated, setLatestGenerated] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [activeTab, setActiveTab] = useState("visitors");
  const [filterToken, setFilterToken] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const origin = useSyncExternalStore(
    () => () => {},
    () => window.location.origin,
    () => ""
  );

  const fetchRecords = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setRefreshing(true);
    try {
      const response = await fetch("/api/submissions", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to refresh records.");
      }
      setLinks(data.links || []);
      setSubmissions(data.submissions || []);
      if (data.storage) setStorageInfo(data.storage);
      setError("");
    } catch (err) {
      if (!silent) {
        setError(err.message || "Unable to fetch latest data.");
      }
    } finally {
      if (!silent) setRefreshing(false);
    }
  }, []);

  // Subtle background sync every 10s while dashboard tab is visible.
  useEffect(() => {
    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        fetchRecords({ silent: true });
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [fetchRecords]);

  const filteredSubmissions = useMemo(() => {
    if (filterToken === "all") return submissions;
    return submissions.filter((sub) => sub.token === filterToken);
  }, [submissions, filterToken]);

  const selectedSubmissionIndex = useMemo(() => {
    if (!selectedId) return -1;
    return filteredSubmissions.findIndex((item) => item.id === selectedId);
  }, [filteredSubmissions, selectedId]);

  const selectedSubmission =
    selectedSubmissionIndex >= 0
      ? filteredSubmissions[selectedSubmissionIndex]
      : null;

  const selectedVisitorNumber =
    selectedSubmissionIndex >= 0
      ? filteredSubmissions.length - selectedSubmissionIndex
      : 0;

  function buildShareUrl(token) {
    return `${origin || ""}/share/${token}`;
  }

  async function handleCopy(key, text) {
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
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      setError("Could not copy to clipboard. Please copy the link manually.");
    }
  }

  async function handleGenerateLink(event) {
    event.preventDefault();
    setGenerating(true);
    setError("");
    try {
      const response = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ label: label.trim() }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to generate link.");
      }

      const fullUrl =
        data.shareUrl || `${window.location.origin}/share/${data.link.token}`;

      setLinks((prev) => [data.link, ...prev]);
      setLatestGenerated({ ...data.link, shareUrl: fullUrl });
      setLabel("");
    } catch (err) {
      setError(err.message || "Could not generate link.");
    } finally {
      setGenerating(false);
    }
  }

  function handleSelectSubmission(id, openDrawer = true) {
    setSelectedId(id);
    if (openDrawer) {
      setDrawerOpen(true);
    }
  }

  const latestSubmissionTime =
    submissions.length > 0 ? submissions[0].submittedAt : null;

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <MapPin className="h-5 w-5 text-teal-400" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                PinShare Admin
              </h1>
              <p className="text-xs text-slate-500">
                Recent GPS Locations &amp; Link Generator
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => fetchRecords()}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        {error && (
          <div
            role="alert"
            className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            <span>{error}</span>
            <button
              type="button"
              onClick={() => setError("")}
              className="text-xs font-semibold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {storageInfo?.isTemporary && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div className="leading-relaxed">
              <strong className="font-semibold">
                Temporary serverless storage active:
              </strong>{" "}
              This host has a read-only app directory (such as Vercel&apos;s{" "}
              <code className="font-mono">/var/task</code>), so records are
              currently saved to{" "}
              <code className="font-mono">{storageInfo.file}</code>. Data may
              reset when serverless instances restart or scale; run on a
              persistent Node server (or mount a writable{" "}
              <code className="font-mono">DATA_DIR</code>) for permanent JSON
              storage.
            </div>
          </div>
        )}

        {/* Generate Link + Summary Stats */}
        <section className="grid gap-4 lg:grid-cols-12">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-8">
            <div className="mb-3">
              <h2 className="text-sm font-semibold text-slate-900">
                Generate a Sharing Link
              </h2>
              <p className="text-xs text-slate-500">
                {storageInfo?.isTemporary ? (
                  <>
                    Each link is unique and saved to{" "}
                    <code className="font-mono text-slate-700">
                      {storageInfo.file}
                    </code>
                    .
                  </>
                ) : (
                  <>
                    Each link is unique and saved permanently in{" "}
                    <code className="font-mono text-slate-700">
                      data/records.json
                    </code>
                    .
                  </>
                )}
              </p>
            </div>

            <form
              onSubmit={handleGenerateLink}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                maxLength={120}
                placeholder="Optional label (e.g., Alex, Delivery drop-off)"
                className="flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-teal-600 focus:ring-2 focus:ring-teal-600/15"
              />
              <button
                type="submit"
                disabled={generating}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Plus className="h-4 w-4" />
                {generating ? "Generating..." : "Generate Link"}
              </button>
            </form>

            {latestGenerated && (
              <div className="mt-4 flex flex-col gap-2.5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-teal-800">
                    New link ready to share
                    {latestGenerated.label ? ` — ${latestGenerated.label}` : ""}
                  </div>
                  <div className="mt-0.5 truncate font-mono text-xs text-slate-700">
                    {latestGenerated.shareUrl}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy("latest", latestGenerated.shareUrl)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50"
                  >
                    {copiedId === "latest" ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy Link
                      </>
                    )}
                  </button>
                  <a
                    href={latestGenerated.shareUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-medium text-teal-800 transition hover:bg-teal-100/50"
                  >
                    Open
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 lg:col-span-4 lg:grid-cols-1 lg:gap-3">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Generated Links
                </p>
                <p className="mt-0.5 text-2xl font-bold text-slate-900">
                  {links.length}
                </p>
              </div>
              <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-600 sm:flex">
                <Link2 className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  Shared Locations
                </p>
                <p className="mt-0.5 text-2xl font-bold text-slate-900">
                  {submissions.length}
                </p>
              </div>
              <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-700 sm:flex">
                <MapPin className="h-5 w-5" />
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm">
              <div className="min-w-0">
                <p className="text-xs font-medium text-slate-500">
                  Latest Activity
                </p>
                <p
                  suppressHydrationWarning
                  className="mt-1 truncate text-sm font-semibold text-slate-900"
                >
                  {latestSubmissionTime
                    ? formatRelativeTime(latestSubmissionTime)
                    : "No submissions"}
                </p>
              </div>
              <div className="hidden h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 sm:flex">
                <Clock className="h-5 w-5" />
              </div>
            </div>
          </div>
        </section>

        {/* Map + Visitors/Links Grid */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Interactive Map */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Interactive Map
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {filteredSubmissions.length}{" "}
                  {filteredSubmissions.length === 1 ? "pin" : "pins"}
                </span>
              </div>

              {links.length > 0 && (
                <select
                  aria-label="Filter locations by link"
                  value={filterToken}
                  onChange={(e) => {
                    setFilterToken(e.target.value);
                    setSelectedId(null);
                    setDrawerOpen(false);
                  }}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 outline-none focus:border-teal-600"
                >
                  <option value="all">All Links ({submissions.length})</option>
                  {links.map((link) => (
                    <option key={link.id} value={link.token}>
                      {link.label || link.token} ({link.submissionCount})
                    </option>
                  ))}
                </select>
              )}
            </div>

            <LocationMap
              submissions={filteredSubmissions}
              selectedId={selectedId}
              onSelect={(id) => handleSelectSubmission(id, true)}
            />

            <p className="mt-2.5 text-[11px] text-slate-400">
              Click any pin to zoom in, see its GPS accuracy circle, and inspect
              full visitor details. Map data &copy; OpenStreetMap contributors.
            </p>
          </div>

          {/* Visitors & Links Panel */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
            <div className="flex items-center border-b border-slate-200 px-3 pt-3">
              <button
                type="button"
                onClick={() => setActiveTab("visitors")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-3 text-sm font-medium transition ${
                  activeTab === "visitors"
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Users className="h-4 w-4" />
                Recent Locations ({filteredSubmissions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("links")}
                className={`inline-flex items-center gap-1.5 border-b-2 px-3 pb-3 text-sm font-medium transition ${
                  activeTab === "links"
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Link2 className="h-4 w-4" />
                Links ({links.length})
              </button>
            </div>

            <div className="max-h-[540px] flex-1 overflow-y-auto p-3">
              {activeTab === "visitors" ? (
                filteredSubmissions.length === 0 ? (
                  <div className="flex h-64 flex-col items-center justify-center px-6 text-center">
                    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                      <MapPin className="h-5 w-5" />
                    </div>
                    <p className="text-sm font-semibold text-slate-800">
                      Waiting for visitors
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-500">
                      When someone opens your link and approves browser GPS
                      permission, their exact coordinates and device details
                      will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredSubmissions.map((sub, idx) => {
                      const visitorNumber = filteredSubmissions.length - idx;
                      const isSelected = sub.id === selectedId;
                      const quality = getAccuracyQuality(sub.accuracy);
                      return (
                        <button
                          key={sub.id}
                          type="button"
                          onClick={() => handleSelectSubmission(sub.id, true)}
                          className={`w-full rounded-xl border p-3.5 text-left transition ${
                            isSelected
                              ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${
                                  isSelected ? "bg-blue-600" : "bg-teal-700"
                                }`}
                              >
                                {visitorNumber}
                              </span>
                              <span className="truncate text-sm font-semibold text-slate-900">
                                {sub.linkLabel || `Visitor #${visitorNumber}`}
                              </span>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                quality.tone === "emerald"
                                  ? "bg-emerald-50 text-emerald-700"
                                  : quality.tone === "blue"
                                  ? "bg-blue-50 text-blue-700"
                                  : "bg-amber-50 text-amber-800"
                              }`}
                            >
                              {formatAccuracy(sub.accuracy)}
                            </span>
                          </div>

                          <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 font-mono text-[11.5px] text-slate-700">
                            <div>
                              <span className="font-sans text-[10px] font-medium uppercase text-slate-400">
                                Lat
                              </span>
                              <div>{formatCoordinate(sub.latitude, 6)}</div>
                            </div>
                            <div>
                              <span className="font-sans text-[10px] font-medium uppercase text-slate-400">
                                Lng
                              </span>
                              <div>{formatCoordinate(sub.longitude, 6)}</div>
                            </div>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                            <span className="inline-flex items-center gap-1">
                              <DeviceBadgeIcon type={sub.device?.type} />
                              {sub.device?.label || sub.device?.type || "Device"}
                            </span>
                            <span>{formatBrowser(sub.browser)}</span>
                            <span>{formatOs(sub.os)}</span>
                          </div>

                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                            <span suppressHydrationWarning>
                              {formatDateTime(sub.submittedAt)}
                            </span>
                            <span className="font-medium text-teal-700">
                              Details →
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )
              ) : links.length === 0 ? (
                <div className="flex h-64 flex-col items-center justify-center px-6 text-center">
                  <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-slate-100 text-slate-400">
                    <Link2 className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-slate-800">
                    No links generated yet
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Click <strong>Generate Link</strong> above to create your
                    first unique URL.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {links.map((link) => {
                    const shareUrl = buildShareUrl(link.token);
                    return (
                      <div
                        key={link.id}
                        className="rounded-xl border border-slate-200 bg-white p-3.5"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="truncate text-sm font-semibold text-slate-900">
                              {link.label || "Untitled Link"}
                            </div>
                            <div
                              suppressHydrationWarning
                              className="mt-0.5 text-[11px] text-slate-500"
                            >
                              Created {formatDateTime(link.createdAt)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setFilterToken(link.token);
                              setActiveTab("visitors");
                            }}
                            className="shrink-0 rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-100"
                          >
                            {link.submissionCount}{" "}
                            {link.submissionCount === 1
                              ? "location"
                              : "locations"}
                          </button>
                        </div>

                        <div className="mt-2.5 truncate rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-1.5 font-mono text-[11.5px] text-slate-600">
                          {shareUrl}
                        </div>

                        <div className="mt-2.5 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy(link.id, shareUrl)}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            {copiedId === link.id ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Copy URL
                              </>
                            )}
                          </button>
                          <a
                            href={`/share/${link.token}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                          >
                            Open
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>

      {drawerOpen && selectedSubmission && (
        <VisitorDetailsDrawer
          submission={selectedSubmission}
          visitorNumber={selectedVisitorNumber}
          onClose={() => setDrawerOpen(false)}
        />
      )}
    </div>
  );
}
