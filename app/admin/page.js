import AdminDashboard from "@/components/AdminDashboard";
import { getDashboardData } from "@/lib/storage";

export const dynamic = "force-dynamic";

export const metadata = {
  title: "Admin Dashboard — PinShare",
  description:
    "Generate unique GPS location-sharing links and inspect all submitted locations on an interactive map.",
};

export default async function AdminPage() {
  let links = [];
  let submissions = [];
  let storage = null;
  let loadError = "";

  try {
    const data = await getDashboardData();
    links = data.links;
    submissions = data.submissions;
    storage = data.storage;
  } catch (err) {
    loadError = err?.message || "Failed to load saved location records.";
  }

  return (
    <AdminDashboard
      initialLinks={links}
      initialSubmissions={submissions}
      initialStorage={storage}
      initialError={loadError}
    />
  );
}

