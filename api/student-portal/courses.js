const { getAuthPool } = require("../_lib/student-portal-auth");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed." });
  }
  try {
    const result = await getAuthPool().query(
      "select id, title, description, level, fee_amount, fee_currency from public.courses where active = true order by title asc"
    );
    return res.status(200).json({ courses: result.rows });
  } catch (error) {
    console.error("[YSCMT course catalogue]", error.message);
    return res.status(503).json({ error: "The course catalogue is temporarily unavailable." });
  }
};
