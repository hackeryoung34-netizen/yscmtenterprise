import { toNodeHandler } from "better-auth/node";
import { getAuth } from "../../lib/student-portal-auth.mjs";

// Vercel's standalone filesystem functions do not reliably expose catch-all
// API routes. vercel.json rewrites every auth sub-path to this stable handler.
const handler = async (req, res) => {
  try {
    const incoming = new URL(req.url || "/", "http://localhost");
    const authPath = incoming.searchParams.get("__authPath");
    if (!authPath) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ message: "Missing authentication route." }));
    }

    incoming.searchParams.delete("__authPath");
    const segments = authPath.split("/").filter(Boolean);
    if (!segments.length || segments.some((part) => part === "." || part === "..")) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ message: "Invalid authentication route." }));
    }

    // Restore the exact Better Auth base path while preserving original query
    // parameters, request method, headers, cookies and body.
    req.url = "/api/student-portal/auth/" +
      segments.map((part) => encodeURIComponent(part)).join("/") +
      incoming.search;

    const auth = await getAuth();
    return toNodeHandler(auth)(req, res);
  } catch (error) {
    console.error("[YSCMT Student Portal auth handler]", error);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json");
    }
    return res.end(JSON.stringify({ message: "Administrator authentication service is temporarily unavailable." }));
  }
};

export default handler;
