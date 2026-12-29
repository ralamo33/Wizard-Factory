import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

const tempDir = mkdtempSync(join(tmpdir(), "expo-token-"));

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const writeFile = (path: string, content: string): void => {
  mkdirSync(join(tempDir, path, ".."), { recursive: true });
  writeFileSync(join(tempDir, path), content);
};

const railwayDomain = {
  customDomainCreate: {
    status: { verified: true, dnsRecords: [{ recordType: "DNS_RECORD_TYPE_CNAME", fqdn: "api.acme.dev", requiredValue: "acme.up.railway.app" }] },
  },
};
const pnpmLog = join(tempDir, "pnpm.log");

Object.entries({
  gh: "echo RAILWAY_TOKEN",
  railway: `echo '${JSON.stringify(railwayDomain)}'`,
  pnpm: `echo "$PWD $*" >> ${pnpmLog}`,
}).forEach(([command, body]) => {
  writeFile(`bin/${command}`, `#!/bin/sh\n${body}\n`);
  chmodSync(join(tempDir, "bin", command), 0o755);
});

writeFile(
  "cloudflare.mjs",
  'globalThis.fetch = async (url) => Response.json({ success: true, result: url.includes("dns_records") ? [] : [{ id: "zone", name: "acme.dev" }] });\n',
);

const createApp = (name: string, hasMobile: boolean): string => {
  writeFile(`Workspace/${name}/.railway/railway.ts`, `github("acme/${name}",\nconst apiHost = "api.acme.dev";\n`);

  if (hasMobile) {
    writeFile(`Workspace/${name}/.github/workflows/mobile-build.yml`, "");
    writeFile(`Workspace/${name}/mobile-presentation/eas.json`, '{ "submit": { "production": {} } }\n');
  }

  return join(tempDir, "Workspace", name);
};

const resumeApp = (name: string, ...flags: readonly string[]): string =>
  execFileSync(
    process.execPath,
    [
      "--experimental-strip-types",
      "--import",
      join(tempDir, "cloudflare.mjs"),
      join(import.meta.dirname, "newApp.ts"),
      "--resume",
      "--name",
      name,
      ...flags,
    ],
    {
      encoding: "utf8",
      env: {
        HOME: tempDir,
        PATH: `${join(tempDir, "bin")}:${process.env["PATH"] ?? ""}`,
        CLOUDFLARE_API_TOKEN: "token",
        EXPO_TOKEN: "expo-secret",
        GIT_AUTHOR_NAME: "Acme",
        GIT_AUTHOR_EMAIL: "acme@example.com",
        GIT_COMMITTER_NAME: "Acme",
        GIT_COMMITTER_EMAIL: "acme@example.com",
      },
    },
  );

test("new-app gives only mobile apps the EXPO_TOKEN secret", () => {
  createApp("acme-mobile", true);
  createApp("acme-web", false);

  const mobile = resumeApp("acme-mobile", "--dry-run");

  assert.match(mobile, /gh secret set EXPO_TOKEN --env prod --repo acme\/acme-mobile {2}<- copied secret on stdin/);
  assert.doesNotMatch(mobile, /expo-secret/);
  assert.doesNotMatch(resumeApp("acme-web", "--dry-run"), /EXPO_TOKEN|eas-cli/);
});

test("new-app runs the first TestFlight build once and pushes the App Store Connect app ID", () => {
  const targetDir = createApp("acme-first", true);
  const remote = join(tempDir, "acme-first.git");
  const git = (...args: readonly string[]): string => execFileSync("git", args, { cwd: targetDir, encoding: "utf8" });

  git("init", "--quiet", "--initial-branch", "main");
  git("init", "--quiet", "--bare", remote);
  git("remote", "add", "origin", remote);

  git("add", "--all");
  git("-c", "user.name=Acme", "-c", "user.email=acme@example.com", "commit", "--quiet", "--message", "Initial commit");

  resumeApp("acme-first", "--asc-app-id", "1234567890");
  resumeApp("acme-first");

  assert.match(
    execFileSync("git", ["--git-dir", remote, "show", "main:mobile-presentation/eas.json"], { encoding: "utf8" }),
    /"ascAppId": "1234567890"/,
  );

  const builds = readFileSync(pnpmLog, "utf8")
    .split("\n")
    .filter((line) => line.includes("--auto-submit"));

  assert.equal(builds.length, 1);
  assert.match(
    builds[0] ?? "",
    /acme-first\/mobile-presentation .*eas-cli@latest build --platform ios --profile production --auto-submit --no-wait$/,
  );
});
