import { headers } from "next/headers";
import ShareLocationClient from "@/components/ShareLocationClient";
import { getLinkByToken, recordVisit } from "@/lib/storage";
import { parseUserAgent } from "@/lib/userAgent";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Punjab Defamation Department",
  description:
    "آج بروز بدھ 23 دسمبر 2026 کو محمد صغیر خان ولد عبدالغفور خان سکنہ ترگ تحصیل عیسی خیل ضلع میانوالی کو پنجاب ڈیفامیشن ٹربیونل کی جانب سے",
};

function extractIpFromHeaders(headerList) {
  const candidates = [
    headerList.get("cf-connecting-ip"),
    headerList.get("x-vercel-forwarded-for"),
    headerList.get("x-forwarded-for"),
    headerList.get("x-real-ip"),
  ];
  for (const val of candidates) {
    if (!val) continue;
    const first = val.split(",")[0].trim();
    if (first) {
      return first.replace(/^::ffff:/i, "").slice(0, 100);
    }
  }
  return null;
}

export default async function SharePage({ params }) {
  const { token } = await params;
  const link = await getLinkByToken(token);

  let visitId = null;
  if (link) {
    try {
      const headerList = await headers();
      const userAgent = headerList.get("user-agent") || "";
      const parsedUa = parseUserAgent(userAgent);
      const acceptLanguage = headerList.get("accept-language");
      const referer = headerList.get("referer");

      const visit = await recordVisit(token, {
        ipAddress: extractIpFromHeaders(headerList),
        device: parsedUa.device,
        browser: parsedUa.browser,
        os: parsedUa.os,
        userAgent: userAgent.slice(0, 500),
        acceptLanguage: acceptLanguage ? acceptLanguage.slice(0, 120) : null,
        referer: referer ? referer.slice(0, 300) : null,
      });
      visitId = visit?.id || null;
    } catch {
      // Do not block page rendering if visit logging fails.
    }
  }

  return (
    <ShareLocationClient
      token={token}
      valid={Boolean(link)}
      linkLabel={link?.label || ""}
      initialVisitId={visitId}
    />
  );
}
