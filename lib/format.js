export function formatCoordinate(value, digits = 6) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

export function formatAccuracy(meters) {
  if (typeof meters !== "number" || !Number.isFinite(meters)) return "—";
  if (meters < 10) {
    return `±${meters.toFixed(1)} m`;
  }
  if (meters < 1000) {
    return `±${Math.round(meters)} m`;
  }
  return `±${(meters / 1000).toFixed(2)} km`;
}

export function getAccuracyQuality(meters) {
  if (typeof meters !== "number" || !Number.isFinite(meters)) {
    return { label: "Unknown", tone: "slate" };
  }
  if (meters <= 25) {
    return { label: "Pinpoint GPS", tone: "emerald" };
  }
  if (meters <= 100) {
    return { label: "Good accuracy", tone: "blue" };
  }
  return { label: "Approximate", tone: "amber" };
}

export function formatDateTime(isoString) {
  if (!isoString) return "—";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function formatRelativeTime(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  if (absSec < 10) return "just now";
  if (absSec < 60) return `${absSec}s ago`;
  const absMin = Math.round(absSec / 60);
  if (absMin < 60) return `${absMin}m ago`;
  const absHour = Math.round(absMin / 60);
  if (absHour < 24) return `${absHour}h ago`;
  const absDay = Math.round(absHour / 24);
  if (absDay < 30) return `${absDay}d ago`;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatBrowser(browser) {
  if (!browser) return "Unknown Browser";
  const major = browser.version ? browser.version.split(".")[0] : "";
  return major ? `${browser.name} ${major}` : browser.name;
}

export function formatOs(os) {
  if (!os) return "Unknown OS";
  return os.version ? `${os.name} ${os.version}` : os.name;
}

