import { createRemoteJWKSet, jwtVerify } from "jose";

const REQUIRED_ENV = ["NEON_AUTH_BASE_URL", "NEON_AUTH_JWKS_URL"];

function requireHttpsUrl(value, name) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`Invalid ${name} configuration`);
  }

  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.hash) {
    throw new Error(`Invalid ${name} configuration`);
  }

  return parsed;
}

/**
 * Creates a verifier for short-lived JWTs issued by YSCMT CALLER's
 * dedicated Neon Managed Better Auth instance.
 *
 * This module verifies identity only. It does not create users, issue tokens,
 * authorize wallet operations, or grant admin privileges.
 */
export function createNeonTokenVerifier({ baseUrl, jwksUrl }) {
  if (!baseUrl || !jwksUrl) {
    throw new Error("Neon Auth URL configuration is required");
  }

  const authUrl = requireHttpsUrl(baseUrl, "NEON_AUTH_BASE_URL");
  const keysUrl = requireHttpsUrl(jwksUrl, "NEON_AUTH_JWKS_URL");
  const issuer = authUrl.origin;
  const jwks = createRemoteJWKSet(keysUrl);

  return async function verifyAccessToken(token) {
    if (typeof token !== "string" || token.length < 20 || token.length > 8192) {
      throw new Error("Unauthorized");
    }

    try {
      const { payload } = await jwtVerify(token, jwks, {
        algorithms: ["EdDSA"],
        issuer,
        audience: issuer
      });

      if (typeof payload.sub !== "string" || payload.sub.length === 0) {
        throw new Error("Unauthorized");
      }

      return Object.freeze({ userId: payload.sub });
    } catch {
      // Never return provider details or token contents to callers or logs.
      throw new Error("Unauthorized");
    }
  };
}

export function createNeonTokenVerifierFromEnv(env = process.env) {
  const missing = REQUIRED_ENV.filter((key) => !env[key]);
  if (missing.length) {
    throw new Error(`Missing required auth configuration: ${missing.join(", ")}`);
  }

  return createNeonTokenVerifier({
    baseUrl: env.NEON_AUTH_BASE_URL,
    jwksUrl: env.NEON_AUTH_JWKS_URL
  });
}

/** Extracts a single Bearer token from a Fetch-compatible Request. */
export function readBearerToken(request) {
  const value = request.headers.get("authorization");
  if (!value || !/^Bearer [^\s]+$/i.test(value)) {
    throw new Error("Unauthorized");
  }
  return value.slice(7);
}

/** Authenticates a request and returns only its stable user identifier. */
export async function requireNeonIdentity(request, verifyAccessToken) {
  if (typeof verifyAccessToken !== "function") {
    throw new Error("Token verifier is not configured");
  }

  const token = readBearerToken(request);
  return verifyAccessToken(token);
}
