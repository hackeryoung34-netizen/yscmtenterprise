import { createAuthClient } from "@neon/auth";

const authBaseUrl =
  typeof window !== "undefined"
    ? `${window.location.origin}/api/caller-auth`
    : "https://www.yscmtenterprise.ng/api/caller-auth";

export const callerAuth = createAuthClient(authBaseUrl, {
  fetchOptions: { credentials: "include" },
});

export async function getCallerAccessToken(): Promise<string> {
  const result = await callerAuth.token();
  const token = result?.data?.token;
  if (typeof token !== "string" || token.length < 20) {
    throw new Error("Your session token is unavailable. Please sign in again.");
  }
  return token;
}
