import { ProfileApp } from "@/components/ProfileApp";
import { isWorkspaceAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const authenticated = await isWorkspaceAuthenticated();
  return <ProfileApp initialAuthenticated={authenticated} />;
}
