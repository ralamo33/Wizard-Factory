import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";

import { copyApp } from "./copyApp.ts";

type Step = Readonly<{ command: string; args: readonly string[]; input?: string }>;

const sourceRepo = join(import.meta.dirname, "..", "..", "..");
const secretNames = ["DATABASE_PASSWORD", "AUTH_DATABASE_PASSWORD", "BETTER_AUTH_SECRET"];

const { values: flags } = parseArgs({
  options: {
    name: { type: "string" },
    domain: { type: "string" },
    web: { type: "string" },
    api: { type: "string" },
    owner: { type: "string" },
    visibility: { type: "string" },
    "dry-run": { type: "boolean", default: false },
  },
});

const rl = createInterface({ input: process.stdin, output: process.stdout });

const report = (message: string): void => {
  process.stdout.write(`${message}\n`);
};

const isSlug = (value: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value);
const isDomain = (value: string): boolean => /^[a-z0-9]+(-[a-z0-9]+)*(\.[a-z0-9]+(-[a-z0-9]+)*)+$/.test(value);
const isOwner = (value: string): boolean => /^[A-Za-z0-9-]+$/.test(value);
const isVisibility = (value: string): boolean => value === "private" || value === "public";

const run = (cwd: string, { command, args, input }: Step): boolean =>
  spawnSync(command, args, { cwd, input, stdio: [input === undefined ? "inherit" : "pipe", "inherit", "inherit"] }).status === 0;

const output = (command: string, args: readonly string[]): string => spawnSync(command, args, { cwd: sourceRepo, encoding: "utf8" }).stdout.trim();

const ask = async (flag: string | undefined, prompt: string, fallback: string, isValid: (value: string) => boolean): Promise<string> => {
  const typed = flag ?? (await rl.question(fallback === "" ? `${prompt}: ` : `${prompt} (${fallback}): `)).trim();
  const answer = typed === "" ? fallback : typed;

  if (isValid(answer)) {
    return answer;
  }

  report(`"${answer}" is not a valid answer.`);

  return ask(undefined, prompt, fallback, isValid);
};

const preflight = (): boolean => {
  const failed = [
    { step: { command: "gh", args: ["auth", "status"] }, login: "gh auth login" },
    { step: { command: "railway", args: ["whoami"] }, login: "railway login" },
  ].filter(({ step }) => !run(sourceRepo, step));

  failed.forEach(({ login }) => {
    report(`Not logged in. Run: ${login}`);
  });

  if (output("git", ["status", "--porcelain"]) !== "") {
    report("Warning: this repo has uncommitted changes; only HEAD is copied.");
  }

  return failed.length === 0;
};

const verifySteps: readonly Step[] = ["install", "lint", "typecheck"].map((script) => ({ command: "pnpm", args: [script] }));

const deploySteps = (name: string, owner: string, isPublic: boolean, webHost: string, apiHost: string, targetDir: string): readonly Step[] => [
  { command: "gh", args: ["repo", "create", `${owner}/${name}`, isPublic ? "--public" : "--private", "--source", targetDir, "--push"] },
  { command: "railway", args: ["init", "--name", name] },
  { command: "railway", args: ["config", "apply", "--yes"] },
  ...secretNames.map((key) => ({
    command: "railway",
    args: ["variable", "set", key, "--stdin", "--service", "api"],
    input: randomBytes(32).toString("hex"),
  })),
  { command: "railway", args: ["domain", webHost, "--service", "web", "--port", "8080"] },
  { command: "railway", args: ["domain", apiHost, "--service", "api", "--port", "3000"] },
];

const formatStep = ({ command, args, input }: Step): string =>
  `${command} ${args.join(" ")}${input === undefined ? "" : "  <- generated secret on stdin"}`;

const main = async (): Promise<number> => {
  if (!preflight()) {
    return 1;
  }

  const name = await ask(flags.name, "App name (lowercase letters, digits, hyphens)", "", isSlug);
  const targetDir = join(homedir(), "Workspace", name);

  if (existsSync(targetDir)) {
    report(`${targetDir} already exists.`);

    return 1;
  }

  const parent = await ask(flags.domain, "Parent domain, e.g. ralamo.app", "", isDomain);
  const web = await ask(flags.web, "Web subdomain", "", isSlug);
  const api = await ask(flags.api, "API subdomain", "api", isSlug);
  const owner = await ask(flags.owner, "GitHub owner", output("gh", ["api", "user", "--jq", ".login"]), isOwner);
  const isPublic = (await ask(flags.visibility, "Visibility, private or public", "private", isVisibility)) === "public";
  const webHost = `${web}.${parent}`;
  const apiHost = `${api}.${parent}`;
  const missing = copyApp({ name, owner, webHost, apiHost }, sourceRepo, targetDir);

  if (missing.length > 0) {
    report(`The template drifted; ${targetDir} is half-renamed. Expected strings not found:`);
    missing.forEach((line) => {
      report(`  ${line}`);
    });

    return 1;
  }

  if (!verifySteps.every((step) => run(targetDir, step))) {
    report(`Checks failed in ${targetDir}.`);

    return 1;
  }

  const steps = deploySteps(name, owner, isPublic, webHost, apiHost, targetDir);

  if (flags["dry-run"]) {
    report(`Dry run: ${targetDir} is ready. These commands would run in it:`);
    steps.forEach((step) => {
      report(`  ${formatStep(step)}`);
    });

    return 0;
  }

  if (!steps.every((step) => run(targetDir, step))) {
    report("Stopped at the failed command above.");

    return 1;
  }

  report(`Add the DNS records printed above for ${webHost} and ${apiHost} at your registrar.`);
  report(`If deploys don't start, give the Railway GitHub app access to ${owner}/${name} (Railway dashboard or GitHub app settings).`);
  report(`App: ${targetDir}`);
  report(`Repo: https://github.com/${owner}/${name}`);
  report(`Railway project: ${name} (run railway open in ${targetDir})`);

  return 0;
};

process.exitCode = await main();
rl.close();
