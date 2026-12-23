import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const project = readFileSync(join(process.argv[2] ?? join(import.meta.dirname, "../.."), "sre/project.json"), "utf8");
const config: unknown = JSON.parse(project);
const url = process.env["SRE_URL"] ?? "";
const token = process.env["SRE_REGISTRATION_TOKEN"] ?? "";

const register = async (): Promise<boolean> => {
  if (!URL.canParse(url) || new URL(url).protocol !== "https:" || token === "") {
    process.stderr.write("Configure HTTPS SRE_URL and SRE_REGISTRATION_TOKEN before registration.\n");

    return false;
  }

  if (typeof config !== "object" || config === null || !("repository" in config) || typeof config.repository !== "string") {
    return false;
  }

  const repo = config.repository;

  if (!/^[A-Za-z0-9-]+\/[A-Za-z0-9-]+$/.test(repo) || (process.argv[3] !== undefined && process.argv[3] !== repo)) {
    return false;
  }

  const origin = new URL(url).origin;
  const response = await fetch(new URL("/v1/register", origin), {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: project,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  }).catch(() => undefined);

  if (response?.ok !== true) {
    process.stderr.write(`Registration failed (${String(response?.status ?? "network error")}).\n`);

    return false;
  }

  const data: unknown = await response.json().catch(() => undefined);

  if (
    typeof data !== "object" ||
    data === null ||
    !("eventToken" in data) ||
    typeof data.eventToken !== "string" ||
    !/^[a-f0-9]{64}$/.test(data.eventToken)
  ) {
    return false;
  }

  return (
    spawnSync("gh", ["secret", "set", "SRE_EVENT_TOKEN", "--env", "prod", "--repo", repo], { input: data.eventToken }).status === 0 &&
    spawnSync("gh", ["variable", "set", "SRE_URL", "--body", origin, "--env", "prod", "--repo", repo]).status === 0
  );
};

if (await register()) {
  process.stdout.write("Registered project with Wizard SRE and configured deployment events.\n");
} else {
  process.stderr.write("Check project configuration, SRE credentials and GitHub prod environment access, then retry registration.\n");
  process.exitCode = 1;
}
