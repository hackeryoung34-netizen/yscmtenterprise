const { getAuth } = require("../../_lib/student-portal-auth");

module.exports = async (req, res) => {
  const { toNodeHandler } = await import("better-auth/node");
  const auth = await getAuth();
  return toNodeHandler(auth)(req, res);
};
