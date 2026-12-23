import ShareLocationClient from "@/components/ShareLocationClient";
import { getLinkByToken } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Share Your Location — PinShare",
  description:
    "Consent-based GPS location sharing. Coordinates are only collected after you allow browser location access.",
};

export default async function SharePage({ params }) {
  const { token } = await params;
  const link = await getLinkByToken(token);

  return (
    <ShareLocationClient
      token={token}
      valid={Boolean(link)}
      linkLabel={link?.label || ""}
    />
  );
}

