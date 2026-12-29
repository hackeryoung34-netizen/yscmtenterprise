import { createAuthClient } from "@neon/auth";

const authBaseUrl =
  typeof window !== "undefined"
    ? `${window.location.origin}/api/caller-auth`
    : "https://www.yscmtenterprise.ng/api/caller-auth";

// The proxy is same-origin, so the browser default same-origin cookie policy
// is sufficient; @neon/auth does not expose Better Auth fetchOptions.
export const callerAuth = createAuthClient(authBaseUrl);

export async function getCallerAccessToken(): Promise<string> {
  const result = await callerAuth.token();
  const token = result?.data?.token;
  if (typeof token !== "string" || token.length < 20) {
    throw new Error("Your session token is unavailable. Please sign in again.");
  }
  return token;
}
