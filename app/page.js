import AdminDashboard from "@/components/AdminDashboard";
import AdminLogin from "@/components/AdminLogin";
import { isServerAuthenticated } from "@/lib/auth";
import { getDashboardData } from "@/lib/storage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await isServerAuthenticated();

  if (!authenticated) {
    return <AdminLogin />;
  }

  const { links, submissions } = await getDashboardData();
  return (
    <AdminDashboard initialLinks={links} initialSubmissions={submissions} />
  );
}

