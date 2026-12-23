function cleanVersion(version) {
  if (!version) return "";
  return version.replace(/_/g, ".").trim();
}

export function parseUserAgent(userAgent = "") {
  const ua = String(userAgent || "");

  // Operating System
  let osName = "Unknown OS";
  let osVersion = "";

  if (/Windows Phone\s?([\d.]+)?/i.test(ua)) {
    osName = "Windows Phone";
    osVersion = cleanVersion(RegExp.$1);
  } else if (/Windows NT\s?([\d.]+)/i.test(ua)) {
    osName = "Windows";
    const nt = RegExp.$1;
    const map = {
      "10.0": "10/11",
      "6.3": "8.1",
      "6.2": "8",
      "6.1": "7",
      "6.0": "Vista",
      "5.1": "XP",
    };
    osVersion = map[nt] || nt;
  } else if (/iPad.*OS\s([\d_]+)/i.test(ua)) {
    osName = "iPadOS";
    osVersion = cleanVersion(RegExp.$1);
  } else if (/(iPhone|iPod).*OS\s([\d_]+)/i.test(ua)) {
    osName = "iOS";
    osVersion = cleanVersion(RegExp.$2);
  } else if (/Android\s?([\d.]+)?/i.test(ua)) {
    osName = "Android";
    osVersion = cleanVersion(RegExp.$1);
  } else if (/CrOS\s[^\s]+\s([\d.]+)/i.test(ua)) {
    osName = "ChromeOS";
    osVersion = cleanVersion(RegExp.$1);
  } else if (/Mac OS X\s([\d_]+)/i.test(ua)) {
    osName = "macOS";
    osVersion = cleanVersion(RegExp.$1);
  } else if (/Mac OS X/i.test(ua) || /Macintosh/i.test(ua)) {
    osName = "macOS";
  } else if (/Linux/i.test(ua)) {
    osName = "Linux";
  }

  // Browser
  let browserName = "Unknown Browser";
  let browserVersion = "";

  if (/EdgA?\/([\d.]+)/i.test(ua)) {
    browserName = "Microsoft Edge";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/OPR\/([\d.]+)/i.test(ua) || /Opera\/([\d.]+)/i.test(ua)) {
    browserName = "Opera";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/SamsungBrowser\/([\d.]+)/i.test(ua)) {
    browserName = "Samsung Internet";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/Firefox\/([\d.]+)/i.test(ua) || /FxiOS\/([\d.]+)/i.test(ua)) {
    browserName = "Firefox";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/CriOS\/([\d.]+)/i.test(ua)) {
    browserName = "Chrome";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/Chrome\/([\d.]+)/i.test(ua) && !/Chromium/i.test(ua)) {
    browserName = "Chrome";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/Chromium\/([\d.]+)/i.test(ua)) {
    browserName = "Chromium";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/Version\/([\d.]+).*Safari/i.test(ua)) {
    browserName = "Safari";
    browserVersion = cleanVersion(RegExp.$1);
  } else if (/Safari\/([\d.]+)/i.test(ua)) {
    browserName = "Safari";
  }

  // Device
  let deviceType = "Desktop";
  let deviceLabel = "Desktop / Laptop";

  if (/iPad/i.test(ua)) {
    deviceType = "Tablet";
    deviceLabel = "iPad";
  } else if (/iPhone/i.test(ua)) {
    deviceType = "Mobile";
    deviceLabel = "iPhone";
  } else if (/iPod/i.test(ua)) {
    deviceType = "Mobile";
    deviceLabel = "iPod touch";
  } else if (/Tablet|PlayBook|Silk/i.test(ua)) {
    deviceType = "Tablet";
    deviceLabel = "Tablet";
  } else if (/Android/i.test(ua)) {
    if (/Mobile/i.test(ua)) {
      deviceType = "Mobile";
      const modelMatch = ua.match(/Android\s[\d.]+;\s*([^;)]+?)(?:\sBuild\/|\))/i);
      deviceLabel = modelMatch ? modelMatch[1].trim() : "Android Phone";
    } else {
      deviceType = "Tablet";
      deviceLabel = "Android Tablet";
    }
  } else if (/Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    deviceType = "Mobile";
    deviceLabel = "Mobile Device";
  } else if (/Macintosh/i.test(ua)) {
    deviceType = "Desktop";
    deviceLabel = "Mac";
  } else if (/Windows/i.test(ua)) {
    deviceType = "Desktop";
    deviceLabel = "Windows PC";
  } else if (/CrOS/i.test(ua)) {
    deviceType = "Desktop";
    deviceLabel = "Chromebook";
  } else if (/Linux/i.test(ua)) {
    deviceType = "Desktop";
    deviceLabel = "Linux PC";
  }

  return {
    device: { type: deviceType, label: deviceLabel },
    browser: { name: browserName, version: browserVersion },
    os: { name: osName, version: osVersion },
  };
}

