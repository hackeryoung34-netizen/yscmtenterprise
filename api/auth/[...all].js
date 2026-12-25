let handlerPromise;

async function getHandler() {
  if (!handlerPromise) {
    handlerPromise = (async () => {
      const [{ toNodeHandler }, { auth }] = await Promise.all([
        import("better-auth/node"),
        import("../_lib/student-auth.mjs")
      ]);
      return toNodeHandler(auth.handler);
    })();
  }
  return handlerPromise;
}

module.exports = async function studentAuthHandler(req, res) {
  try {
    const handler = await getHandler();
    return await handler(req, res);
  } catch (error) {
    console.error("[YSCMT Student Auth] Request handler unavailable.", {
      name: error && error.name,
      code: error && error.code
    });
    if (!res.headersSent) {
      res.statusCode = 503;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify({ error: "Student Portal authentication is temporarily unavailable." }));
    }
  }
};

module.exports.config = { api: { bodyParser: false } };
