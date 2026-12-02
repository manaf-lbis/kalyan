import { McpSettingsApp } from "@/components/McpSettingsApp";
import { isWorkspaceAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function McpPage() {
  const authenticated = await isWorkspaceAuthenticated();
  return <McpSettingsApp initialAuthenticated={authenticated} />;
}
