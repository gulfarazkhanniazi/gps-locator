"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import { Maximize2, MapPin } from "lucide-react";
import {
  formatAccuracy,
  formatBrowser,
  formatCoordinate,
  formatDateTime,
  formatOs,
} from "@/lib/format";

function escapeHtml(text) {
  return String(text ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function createPinIcon(label, isSelected) {
  return L.divIcon({
    className: "gps-pin-wrapper",
    html: `
      <div class="gps-pin ${isSelected ? "is-selected" : ""}">
        ${isSelected ? '<span class="gps-pin-pulse"></span>' : ""}
        <span class="gps-pin-inner">${escapeHtml(label)}</span>
      </div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 34],
    popupAnchor: [0, -34],
  });
}

function buildPopupHtml(submission, indexNumber) {
  const title = submission.linkLabel
    ? escapeHtml(submission.linkLabel)
    : `Visitor #${indexNumber}`;
  const coords = `${formatCoordinate(submission.latitude, 6)}, ${formatCoordinate(
    submission.longitude,
    6
  )}`;

  return `
    <div style="min-width: 210px; font-family: var(--font-sans, sans-serif);">
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:6px;">
        <strong style="font-size:13px; color:#0f172a;">${title}</strong>
        <span style="font-size:11px; padding:2px 6px; border-radius:9999px; background:#eff6ff; color:#1d4ed8; font-weight:600;">
          ${escapeHtml(formatAccuracy(submission.accuracy))}
        </span>
      </div>
      <div style="font-family:var(--font-mono, monospace); font-size:11.5px; color:#334155; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px; padding:5px 7px; margin-bottom:6px;">
        ${escapeHtml(coords)}
      </div>
      <div style="font-size:11.5px; color:#475569; margin-bottom:2px;">
        ${escapeHtml(submission.device?.label || submission.device?.type || "Device")} · ${escapeHtml(formatBrowser(submission.browser))} · ${escapeHtml(formatOs(submission.os))}
      </div>
      <div style="font-size:11px; color:#64748b;">
        ${escapeHtml(formatDateTime(submission.submittedAt))}
      </div>
    </div>
  `;
}

export default function LocationMap({
  submissions,
  selectedId,
  onSelect,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersLayerRef = useRef(null);
  const accuracyCircleRef = useRef(null);
  const markersByIdRef = useRef(new Map());
  const hasFittedOnceRef = useRef(false);
  const onSelectRef = useRef(onSelect);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // Initialize Leaflet map once.
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [20, 0],
      zoom: 2,
      scrollWheelZoom: true,
      worldCopyJump: true,
    });

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxNativeZoom: 19,
      maxZoom: 20,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors',
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    const markersById = markersByIdRef.current;
    mapRef.current = map;
    markersLayerRef.current = markersLayer;

    // Keep map tiles properly sized on mount and container resizes.
    const resizeTimer = setTimeout(() => {
      map.invalidateSize();
    }, 150);

    let resizeObserver = null;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      resizeObserver = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObserver.observe(containerRef.current);
    }

    return () => {
      clearTimeout(resizeTimer);
      if (resizeObserver) resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      markersLayerRef.current = null;
      accuracyCircleRef.current = null;
      markersById.clear();
      hasFittedOnceRef.current = false;
    };
  }, []);

  // Update markers whenever submissions or selection change.
  useEffect(() => {
    const map = mapRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();
    markersByIdRef.current.clear();

    if (accuracyCircleRef.current) {
      map.removeLayer(accuracyCircleRef.current);
      accuracyCircleRef.current = null;
    }

    const gpsSubmissions = submissions.filter(
      (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude)
    );
    const total = gpsSubmissions.length;
    const latLngs = [];

    gpsSubmissions.forEach((submission, idx) => {
      const lat = submission.latitude;
      const lng = submission.longitude;

      const latLng = [lat, lng];
      latLngs.push(latLng);
      const isSelected = submission.id === selectedId;
      const numberLabel = total - idx;

      const marker = L.marker(latLng, {
        icon: createPinIcon(numberLabel, isSelected),
        zIndexOffset: isSelected ? 1000 : 0,
      });

      marker.bindPopup(buildPopupHtml(submission, numberLabel), {
        closeButton: true,
        maxWidth: 280,
      });

      marker.on("click", () => {
        if (onSelectRef.current) {
          onSelectRef.current(submission.id);
        }
      });

      marker.addTo(markersLayer);
      markersByIdRef.current.set(submission.id, marker);

      if (isSelected && Number.isFinite(submission.accuracy) && submission.accuracy > 0) {
        accuracyCircleRef.current = L.circle(latLng, {
          radius: submission.accuracy,
          color: "#2563eb",
          weight: 2,
          opacity: 0.75,
          fillColor: "#3b82f6",
          fillOpacity: 0.14,
        }).addTo(map);
      } else if (Number.isFinite(submission.accuracy) && submission.accuracy > 0) {
        L.circle(latLng, {
          radius: submission.accuracy,
          color: "#0f766e",
          weight: 1,
          opacity: 0.45,
          fillColor: "#14b8a6",
          fillOpacity: 0.08,
        }).addTo(markersLayer);
      }
    });

    if (!hasFittedOnceRef.current && latLngs.length > 0) {
      hasFittedOnceRef.current = true;
      if (latLngs.length === 1) {
        map.setView(latLngs[0], 16);
      } else {
        map.fitBounds(L.latLngBounds(latLngs), { padding: [48, 48], maxZoom: 16 });
      }
    }
  }, [submissions, selectedId]);

  // Focus map when user selects a submission.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !selectedId) return;

    const submission = submissions.find((item) => item.id === selectedId);
    if (
      !submission ||
      !Number.isFinite(submission.latitude) ||
      !Number.isFinite(submission.longitude)
    ) {
      return;
    }

    const currentZoom = map.getZoom();
    const targetZoom = Math.max(currentZoom, 17);
    map.flyTo([submission.latitude, submission.longitude], targetZoom, {
      duration: 0.6,
    });

    const marker = markersByIdRef.current.get(selectedId);
    if (marker) {
      marker.openPopup();
    }
  }, [selectedId, submissions]);

  function handleFitAll() {
    const map = mapRef.current;
    if (!map || submissions.length === 0) return;
    const latLngs = submissions
      .filter(
        (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude)
      )
      .map((s) => [s.latitude, s.longitude]);
    if (latLngs.length === 0) return;
    if (latLngs.length === 1) {
      map.flyTo(latLngs[0], 15, { duration: 0.5 });
    } else {
      map.fitBounds(L.latLngBounds(latLngs), {
        padding: [48, 48],
        maxZoom: 16,
      });
    }
  }

  const gpsCount = submissions.filter(
    (s) => Number.isFinite(s.latitude) && Number.isFinite(s.longitude)
  ).length;

  return (
    <div className="relative h-[420px] sm:h-[480px] lg:h-[540px] w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
      <div ref={containerRef} className="h-full w-full" />

      {gpsCount > 0 && (
        <button
          type="button"
          onClick={handleFitAll}
          title="Fit all submitted pins in view"
          className="absolute right-3 top-3 z-[400] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white/95 px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm backdrop-blur transition hover:bg-white hover:text-slate-900"
        >
          <Maximize2 className="h-3.5 w-3.5" />
          Fit all
        </button>
      )}

      {gpsCount === 0 && (
        <div className="pointer-events-none absolute inset-0 z-[400] flex items-center justify-center bg-slate-900/10 p-4 backdrop-blur-[1px]">
          <div className="max-w-xs rounded-2xl border border-slate-200 bg-white/95 p-5 text-center shadow-lg">
            <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-teal-50 text-teal-700">
              <MapPin className="h-5 w-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900">
              No locations submitted yet
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Generate a unique link and share it. Pins will appear here once a
              visitor grants browser GPS permission.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
