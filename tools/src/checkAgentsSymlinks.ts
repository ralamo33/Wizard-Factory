import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, readlinkSync } from "node:fs";
import { basename, dirname, join } from "node:path";

const root = join(import.meta.dirname, "..", "..");

const claudeFiles = execFileSync("git", ["ls-files", "-z", "*CLAUDE.md"], { cwd: root, encoding: "utf8" })
  .split("\0")
  .filter((path) => basename(path) === "CLAUDE.md");

const isAgentsSymlink = (agentsPath: string): boolean =>
  existsSync(agentsPath) && lstatSync(agentsPath).isSymbolicLink() && readlinkSync(agentsPath) === "CLAUDE.md";

const violations = claudeFiles
  .map((claudePath) => join(dirname(claudePath), "AGENTS.md"))
  .filter((agentsPath) => !isAgentsSymlink(join(root, agentsPath)));

violations.forEach((agentsPath) => {
  console.error(`${agentsPath} must be a symlink to CLAUDE.md; run: ln -s CLAUDE.md ${agentsPath}`);
});

process.exitCode = violations.length === 0 ? 0 : 1;
