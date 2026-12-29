module.exports = async function callerAuthProxy(req, res) {
  const base = process.env.NEON_AUTH_BASE_URL;
  let upstreamBase;
  try { upstreamBase = new URL(base); } catch { return res.status(503).json({ error: "Authentication service is not configured." }); }
  if (upstreamBase.protocol !== "https:" || upstreamBase.username || upstreamBase.password || upstreamBase.hash) {
    return res.status(503).json({ error: "Authentication service is not configured." });
  }
  const incoming = new URL(req.url, "https://caller.invalid");
  const prefix = "/api/caller-auth";
  const suffix = incoming.pathname.startsWith(prefix) ? incoming.pathname.slice(prefix.length) : "";
  const target = new URL(upstreamBase.toString().replace(/\/$/, "") + suffix + incoming.search);
  const headers = new Headers();
  for (const name of ["accept", "content-type", "cookie", "user-agent"]) {
    const value = req.headers[name];
    if (typeof value === "string") headers.set(name, value);
  }
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const proto = req.headers["x-forwarded-proto"] || "https";
  if (host) headers.set("origin", proto + "://" + host);
  // Do not forward the app hostname to Managed Better Auth; the upstream
  // request Host must remain the Neon Auth hostname. The trusted Origin above
  // identifies the caller app and is validated against Neon Auth domains.
  let body;
  if (req.method !== "GET" && req.method !== "HEAD" && req.body !== undefined && req.body !== null) {
    body = typeof req.body === "string" ? req.body : JSON.stringify(req.body);
  }
  try {
    const upstream = await fetch(target, { method: req.method, headers, body, redirect: "manual" });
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
    const bytes = Buffer.from(await upstream.arrayBuffer());
    return res.send(bytes);
  } catch {
    return res.status(502).json({ error: "Authentication service is temporarily unavailable." });
  }
};
