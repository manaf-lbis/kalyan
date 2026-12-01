import { BulkImportApp } from "@/components/BulkImportApp";
import { isWorkspaceAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function BulkImportPage() {
  const authenticated = await isWorkspaceAuthenticated();
  return <BulkImportApp initialAuthenticated={authenticated} />;
}
