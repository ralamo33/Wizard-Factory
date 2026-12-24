import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

["gh", "railway"].forEach((command) => {
  writeFile(`bin/${command}`, command === "railway" ? "#!/bin/sh\necho '{}'\n" : "#!/bin/sh\n");
  chmodSync(join(tempDir, "bin", command), 0o755);
});

writeFile("cloudflare.mjs", 'globalThis.fetch = async () => Response.json({ success: true, result: [{ id: "zone", name: "acme.dev" }] });\n');

const dryRun = (name: string, hasMobile: boolean): string => {
  writeFile(`Workspace/${name}/.railway/railway.ts`, `github("acme/${name}",\nconst apiHost = "api.acme.dev";\n`);

  if (hasMobile) {
    writeFile(`Workspace/${name}/.github/workflows/mobile-build.yml`, "");
  }

  return execFileSync(
    process.execPath,
    [
      "--experimental-strip-types",
      "--import",
      join(tempDir, "cloudflare.mjs"),
      join(import.meta.dirname, "newApp.ts"),
      "--resume",
      "--dry-run",
      "--name",
      name,
    ],
    {
      encoding: "utf8",
      env: { HOME: tempDir, PATH: `${join(tempDir, "bin")}:${process.env["PATH"] ?? ""}`, CLOUDFLARE_API_TOKEN: "token", EXPO_TOKEN: "expo-secret" },
    },
  );
};

test("new-app gives only mobile apps the EXPO_TOKEN secret", () => {
  const mobile = dryRun("acme-mobile", true);

  assert.match(mobile, /gh secret set EXPO_TOKEN --env prod --repo acme\/acme-mobile {2}<- copied secret on stdin/);
  assert.doesNotMatch(mobile, /expo-secret/);
  assert.doesNotMatch(dryRun("acme-web", false), /EXPO_TOKEN/);
});
