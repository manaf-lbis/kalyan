import { LedgerApp } from "@/components/LedgerApp";
import { isWorkspaceAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const authenticated = await isWorkspaceAuthenticated();
  return <LedgerApp initialAuthenticated={authenticated} />;
}
