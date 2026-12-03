import { OAuthAuthorizeClient } from "@/components/OAuthAuthorizeClient";

export const dynamic = "force-dynamic";

export default async function OAuthAuthorizePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;

  const str = (key: string) => {
    const v = sp[key];
    return typeof v === "string" ? v : "";
  };

  return (
    <OAuthAuthorizeClient
      clientId={str("client_id")}
      redirectUri={str("redirect_uri")}
      state={str("state")}
      codeChallenge={str("code_challenge")}
      codeChallengeMethod={str("code_challenge_method") || "S256"}
    />
  );
}
