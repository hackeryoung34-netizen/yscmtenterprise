const { toNodeHandler } = require("better-auth/node");
const { getAuth } = require("../../_lib/student-portal-auth");

module.exports = (req, res) => toNodeHandler(getAuth())(req, res);
