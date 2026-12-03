import { OAuthAuthorizeClient } from "@/components/OAuthAuthorizeClient";
import { isWorkspaceAuthenticated } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function OAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [authenticated, sp] = await Promise.all([
    isWorkspaceAuthenticated(),
    searchParams,
  ]);

  const str = (key: string) => {
    const v = sp[key];
    return typeof v === "string" ? v : "";
  };

  return (
    <OAuthAuthorizeClient
      initialAuthenticated={authenticated}
      clientId={str("client_id")}
      redirectUri={str("redirect_uri")}
      state={str("state")}
      codeChallenge={str("code_challenge")}
      codeChallengeMethod={str("code_challenge_method") || "S256"}
    />
  );
}
