import { toNodeHandler } from "better-auth/node";
import { getAuth } from "./auth-config.mjs";

const handler = async (req, res) => {
  const auth = await getAuth();
  return toNodeHandler(auth)(req, res);
};
export default handler;
