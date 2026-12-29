import { createAuthClient } from "@neon/auth";

let client: ReturnType<typeof createAuthClient> | null = null;

/**
 * Browser-side Neon Managed Better Auth client for YSCMT CALLER.
 * The URL is public configuration, never a secret. Keep credentials and
 * database connection strings out of the app bundle.
 */
export function getCallerAuth() {
  const baseUrl = process.env.EXPO_PUBLIC_NEON_AUTH_URL;

  if (!baseUrl) {
    throw new Error(
      "YSCMT CALLER authentication is not configured for this build. Please try again later."
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    throw new Error("YSCMT CALLER authentication configuration is invalid.");
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new Error("YSCMT CALLER authentication must use a secure HTTPS URL.");
  }

  if (!client) client = createAuthClient(parsed.toString());
  return client;
}
