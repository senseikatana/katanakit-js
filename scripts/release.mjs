import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync("package.json", "utf8"));

execFileSync("node", ["scripts/generate-release-notes.mjs", `v${pkg.version}`, "--write"], {
	stdio: "inherit",
});
execFileSync("node", ["scripts/npm-publish.mjs"], { stdio: "inherit" });
