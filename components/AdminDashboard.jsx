"use client";

import dynamic from "next/dynamic";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  AlertTriangle,
  Check,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Link2,
  MapPin,
  Monitor,
  Plus,
  RefreshCw,
  Smartphone,
  Tablet,
  Trash2,
  Upload,
  Users,
  Wifi,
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
  const [mutatingId, setMutatingId] = useState(null);
  const [resetting, setResetting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [error, setError] = useState(initialError || "");
  const [notice, setNotice] = useState("");
  const [latestGenerated, setLatestGenerated] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [activeTab, setActiveTab] = useState("visitors");
  const [filterToken, setFilterToken] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const fileInputRef = useRef(null);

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

  const filteredGpsCount = useMemo(() => {
    return filteredSubmissions.filter(
      (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude)
    ).length;
  }, [filteredSubmissions]);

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

  const fullJsonText = useMemo(() => {
    return JSON.stringify(
      {
        storage: storageInfo,
        links,
        submissions,
      },
      null,
      2
    );
  }, [storageInfo, links, submissions]);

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
    setNotice("");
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

  async function handleDeleteSubmission(id) {
    if (!window.confirm("Delete this location record permanently?")) return;
    setMutatingId(id);
    setError("");
    try {
      const res = await fetch(`/api/submissions?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete location.");
      }
      if (selectedId === id) {
        setSelectedId(null);
        setDrawerOpen(false);
      }
      await fetchRecords({ silent: true });
      setNotice("Location record deleted.");
    } catch (err) {
      setError(err.message || "Could not delete location.");
    } finally {
      setMutatingId(null);
    }
  }

  async function handleDeleteLink(link) {
    const msg =
      link.submissionCount > 0
        ? `Delete link "${link.label || link.token}" and its ${
            link.submissionCount
          } saved location(s)?`
        : `Delete link "${link.label || link.token}"?`;
    if (!window.confirm(msg)) return;

    setMutatingId(link.id);
    setError("");
    try {
      const res = await fetch(
        `/api/links?id=${encodeURIComponent(link.id)}&deleteSubmissions=true`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete link.");
      }
      if (filterToken === link.token) {
        setFilterToken("all");
      }
      if (latestGenerated?.id === link.id) {
        setLatestGenerated(null);
      }
      await fetchRecords({ silent: true });
      setNotice("Link deleted.");
    } catch (err) {
      setError(err.message || "Could not delete link.");
    } finally {
      setMutatingId(null);
    }
  }

  async function handleResetAll() {
    if (
      !window.confirm(
        "Reset all data? This will permanently delete ALL generated links and ALL submitted locations from the JSON store."
      )
    ) {
      return;
    }

    setResetting(true);
    setError("");
    try {
      const res = await fetch("/api/submissions?all=true", {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to reset all data.");
      }
      setLinks([]);
      setSubmissions([]);
      setLatestGenerated(null);
      setSelectedId(null);
      setDrawerOpen(false);
      setFilterToken("all");
      setNotice("All links and location records have been reset.");
    } catch (err) {
      setError(err.message || "Could not reset data.");
    } finally {
      setResetting(false);
    }
  }

  function handleDownloadJson() {
    const blob = new Blob(
      [JSON.stringify({ links, submissions }, null, 2) + "\n"],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pinshare-records-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleImportFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImporting(true);
    setError("");
    setNotice("");
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to import JSON file.");
      }
      setLinks(data.links || []);
      setSubmissions(data.submissions || []);
      setNotice(
        `Imported ${data.imported?.addedLinks || 0} link(s) and ${
          data.imported?.addedSubmissions || 0
        } location(s).`
      );
    } catch (err) {
      setError(err.message || "Invalid JSON file.");
    } finally {
      setImporting(false);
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
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <MapPin className="h-5 w-5 text-teal-400" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-slate-900">
                PinShare Admin
              </h1>
              <p className="text-xs text-slate-500">
                GPS Locations, Device/IP Logs &amp; JSON Store
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadJson}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Export JSON</span>
            </button>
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
            {(links.length > 0 || submissions.length > 0) && (
              <button
                type="button"
                onClick={handleResetAll}
                disabled={resetting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-60"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>{resetting ? "Resetting..." : "Reset All"}</span>
              </button>
            )}
          </div>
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

        {notice && (
          <div
            role="status"
            className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice("")}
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
              <code className="font-mono">BLOB_READ_WRITE_TOKEN</code> is not
              configured and the app directory is read-only, so records are
              currently saved to{" "}
              <code className="font-mono">{storageInfo.file}</code>. To save{" "}
              <code className="font-mono">records.json</code> permanently on
              Vercel across refreshes, connect a{" "}
              <strong>Vercel Blob</strong> store in your Vercel project
              (Storage → Create → Blob) and redeploy.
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
                {storageInfo?.mode === "mongodb" ? (
                  <>
                    Each link is unique and saved permanently in{" "}
                    <code className="font-mono text-slate-700">
                      {storageInfo.file}
                    </code>
                    .
                  </>
                ) : storageInfo?.mode === "vercel-blob" ? (
                  <>
                    Each link is unique and saved permanently in{" "}
                    <code className="font-mono text-slate-700">
                      Vercel Blob (pinshare/records.json)
                    </code>
                    .
                  </>
                ) : storageInfo?.isTemporary ? (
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

        {/* Map + Visitors/Links/JSON Grid */}
        <section className="grid gap-6 lg:grid-cols-12">
          {/* Interactive Map */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-semibold text-slate-900">
                  Interactive Map
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {filteredGpsCount}{" "}
                  {filteredGpsCount === 1 ? "pin" : "pins"}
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

          {/* Visitors / Links / Raw JSON Panel */}
          <div className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm lg:col-span-5">
            <div className="flex items-center overflow-x-auto border-b border-slate-200 px-3 pt-3">
              <button
                type="button"
                onClick={() => setActiveTab("visitors")}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-3 text-sm font-medium transition ${
                  activeTab === "visitors"
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Users className="h-4 w-4" />
                Locations ({filteredSubmissions.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("links")}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-3 text-sm font-medium transition ${
                  activeTab === "links"
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Link2 className="h-4 w-4" />
                Links ({links.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("json")}
                className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 pb-3 text-sm font-medium transition ${
                  activeTab === "json"
                    ? "border-teal-700 text-teal-800"
                    : "border-transparent text-slate-500 hover:text-slate-800"
                }`}
              >
                <Code2 className="h-4 w-4" />
                Raw JSON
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
                      permission, their exact coordinates, IP address, and
                      device details will appear here.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {filteredSubmissions.map((sub, idx) => {
                      const visitorNumber = filteredSubmissions.length - idx;
                      const isSelected = sub.id === selectedId;
                      const hasGps =
                        Number.isFinite(sub.latitude) &&
                        Number.isFinite(sub.longitude);
                      const quality = hasGps
                        ? getAccuracyQuality(sub.accuracy)
                        : null;
                      return (
                        <div
                          key={sub.id}
                          className={`rounded-xl border p-3.5 transition ${
                            isSelected
                              ? "border-blue-500 bg-blue-50/50 ring-1 ring-blue-500/30"
                              : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleSelectSubmission(sub.id, true)
                              }
                              className="flex min-w-0 flex-1 items-center gap-2 text-left"
                            >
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
                            </button>
                            <div className="flex shrink-0 items-center gap-1.5">
                              {hasGps && quality ? (
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                    quality.tone === "emerald"
                                      ? "bg-emerald-50 text-emerald-700"
                                      : quality.tone === "blue"
                                      ? "bg-blue-50 text-blue-700"
                                      : "bg-amber-50 text-amber-800"
                                  }`}
                                >
                                  {formatAccuracy(sub.accuracy)}
                                </span>
                              ) : (
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                  Opened · No GPS
                                </span>
                              )}
                              <button
                                type="button"
                                disabled={mutatingId === sub.id}
                                onClick={() => handleDeleteSubmission(sub.id)}
                                title="Delete this location"
                                className="rounded-md p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleSelectSubmission(sub.id, true)}
                            className="mt-2.5 block w-full text-left"
                          >
                            {hasGps ? (
                              <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 font-mono text-[11.5px] text-slate-700">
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
                            ) : (
                              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-2.5 py-2 text-[11.5px] text-slate-500">
                                Link opened — waiting for GPS permission
                              </div>
                            )}

                            <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                              <span className="inline-flex items-center gap-1">
                                <DeviceBadgeIcon type={sub.device?.type} />
                                {sub.device?.label ||
                                  sub.device?.type ||
                                  "Device"}
                              </span>
                              <span>{formatBrowser(sub.browser)}</span>
                              <span>{formatOs(sub.os)}</span>
                              {sub.ipAddress && (
                                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500">
                                  <Wifi className="h-3 w-3" />
                                  {sub.ipAddress}
                                </span>
                              )}
                            </div>

                            <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400">
                              <span suppressHydrationWarning>
                                {formatDateTime(sub.submittedAt)}
                              </span>
                              <span className="font-medium text-teal-700">
                                Full Info &amp; JSON →
                              </span>
                            </div>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )
              ) : activeTab === "links" ? (
                links.length === 0 ? (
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
                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setFilterToken(link.token);
                                  setActiveTab("visitors");
                                }}
                                className="rounded-full bg-teal-50 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800 transition hover:bg-teal-100"
                              >
                                {link.submissionCount}{" "}
                                {link.submissionCount === 1
                                  ? "location"
                                  : "locations"}
                              </button>
                              <button
                                type="button"
                                disabled={mutatingId === link.id}
                                onClick={() => handleDeleteLink(link)}
                                title="Delete link"
                                className="rounded-md p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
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
                )
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs text-slate-500">
                      File:{" "}
                      <code className="font-mono text-slate-700">
                        {storageInfo?.file || "data/records.json"}
                      </code>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy("fullJson", fullJsonText)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        {copiedId === "fullJson" ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy JSON
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={handleDownloadJson}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                      <button
                        type="button"
                        disabled={importing}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        {importing ? "Importing..." : "Import"}
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/json,.json"
                        onChange={handleImportFile}
                        className="hidden"
                      />
                    </div>
                  </div>

                  <pre className="max-h-[450px] overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3.5 font-mono text-[11px] leading-relaxed text-emerald-300">
                    {fullJsonText}
                  </pre>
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
          onDelete={handleDeleteSubmission}
          deleting={mutatingId === selectedSubmission.id}
        />
      )}
    </div>
  );
}
