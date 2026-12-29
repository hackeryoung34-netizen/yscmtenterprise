// Shared proxy for the exact Neon Auth endpoints used by the CALLER web client.
// Kept under api with a leading underscore so Vercel does not deploy it as a route.
module.exports = function createCallerAuthProxy(endpoint) {
  return async function callerAuthProxy(req, res) {
    const base = process.env.NEON_AUTH_BASE_URL;
    let upstreamBase;
    try {
      upstreamBase = new URL(base);
    } catch {
      return res.status(503).json({ error: "Authentication service is not configured." });
    }
    if (upstreamBase.protocol !== "https:" || upstreamBase.username || upstreamBase.password || upstreamBase.hash) {
      return res.status(503).json({ error: "Authentication service is not configured." });
    }

    const incoming = new URL(req.url, "https://caller.invalid");
    const target = new URL(
      upstreamBase.toString().replace(/\\/$/, "") + "/" + endpoint + incoming.search
    );
    const headers = new Headers();
    for (const name of ["accept", "content-type", "cookie", "user-agent", "accept-language"]) {
      const value = req.headers[name];
      if (typeof value === "string") headers.set(name, value);
    }

    // Only pass an Origin already allowlisted in Neon Auth; never trust a forwarded Host.
    const allowedOrigins = new Set([
      "https://yscmt-caller.vercel.app",
      "https://www.yscmtenterprise.ng",
    ]);
    const requestOrigin = req.headers.origin;
    headers.set("origin", allowedOrigins.has(requestOrigin) ? requestOrigin : "https://yscmt-caller.vercel.app");

    let body;
    if (req.method !== "GET" && req.method !== "HEAD" && req.body !== undefined && req.body !== null) {
      body = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
    }

    try {
      const upstream = await fetch(target, {
        method: req.method,
        headers,
        body,
        redirect: "manual",
      });
      res.status(upstream.status);
      for (const name of ["content-type", "cache-control", "retry-after", "location"]) {
        const value = upstream.headers.get(name);
        if (value) res.setHeader(name, value);
      }
      if (typeof upstream.headers.getSetCookie === "function") {
        const cookies = upstream.headers.getSetCookie();
        if (cookies.length) res.setHeader("set-cookie", cookies);
      } else {
        const cookie = upstream.headers.get("set-cookie");
        if (cookie) res.setHeader("set-cookie", cookie);
      }
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Vary", "Origin");
      const bytes = Buffer.from(await upstream.arrayBuffer());
      return res.send(bytes);
    } catch {
      return res.status(502).json({ error: "Authentication service is temporarily unavailable." });
    }
  };
};
