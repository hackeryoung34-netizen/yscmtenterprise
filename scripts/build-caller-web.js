const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const appRoot = path.join(root, "caller-app");
const outputRoot = path.join(root, "caller");
const tempOutput = fs.mkdtempSync(path.join(os.tmpdir(), "yscmt-caller-web-"));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

function run(args, label) {
  const result = spawnSync(npm, args, { cwd: appRoot, stdio: "inherit", env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(label + " failed with exit code " + result.status);
}

try {
  if (fs.existsSync(outputRoot)) {
    throw new Error("Refusing to overwrite an existing /caller directory. Review it before integration.");
  }
  run(["install", "--no-package-lock", "--no-audit", "--no-fund"], "Caller dependency installation");
  run(["run", "typecheck"], "Caller TypeScript validation");
  run(["run", "export:web", "--", "--output-dir", tempOutput], "Caller web export");
  fs.mkdirSync(outputRoot, { recursive: true });
  fs.cpSync(tempOutput, outputRoot, { recursive: true, errorOnExist: false, force: false });
  if (!fs.existsSync(path.join(outputRoot, "index.html"))) {
    throw new Error("Caller export did not produce caller/index.html.");
  }
  process.stdout.write("YSCMT Caller web export copied to /caller.\n");
} finally {
  fs.rmSync(tempOutput, { recursive: true, force: true });
}
