import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { copyApp, type Platform } from "./copyApp.ts";

const sourceRepo = join(import.meta.dirname, "..", "..", "..");
const tempDir = mkdtempSync(join(tmpdir(), "new-app-"));

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

const mobilePaths = ["mobile-presentation", "mobile-device", ".github/workflows/mobile-build.yml"];
const webPaths = ["web", "Dockerfile.web", "docker"];

type Case = Readonly<{ platform: Platform; removed: readonly string[]; kept: readonly string[]; stale: RegExp; staleIn: readonly string[] }>;

const cases: readonly Case[] = [
  { platform: "both", removed: [], kept: [...mobilePaths, ...webPaths], stale: /$^/, staleIn: [] },
  {
    platform: "web",
    removed: mobilePaths,
    kept: webPaths,
    stale: /mobile|\bexpo\b|iphone|maestro/i,
    staleIn: [
      "package.json",
      "pnpm-workspace.yaml",
      "knip.json",
      ".gitignore",
      ".dependency-cruiser.json",
      "tools/src/checkTsconfigs.ts",
      "README.md",
    ],
  },
  {
    platform: "mobile",
    removed: webPaths,
    kept: mobilePaths,
    stale: /\bweb\b|WEB_|VITE_/i,
    staleIn: [
      "package.json",
      "pnpm-workspace.yaml",
      "knip.json",
      "tools/src/checkTsconfigs.ts",
      "Dockerfile.api",
      ".env-docker.example",
      ".railway/railway.ts",
      ".grafana/grafana.ts",
      "compose.yaml",
      ".github/workflows/ci.yml",
      "README.md",
    ],
  },
];

cases.forEach(({ platform, removed, kept, stale, staleIn }) => {
  test(`copyApp creates a renamed ${platform} app that passes the repo checks`, () => {
    const targetDir = join(tempDir, `acme-${platform}`);
    const webHost = platform === "mobile" ? undefined : "notes.acme.dev";
    const expoProjectId = platform === "web" ? undefined : "11111111-2222-4333-8444-555555555555";
    const missing = copyApp({ name: "acme-notes", owner: "acme", platform, webHost, apiHost: "api.acme.dev", expoProjectId }, sourceRepo, targetDir);
    const read = (file: string): string => readFileSync(join(targetDir, file), "utf8");
    const isPresent = (path: string): boolean => existsSync(join(targetDir, path));

    assert.deepEqual(missing, []);

    const project = read("sre/project.json");

    assert.match(project, /"id": "acme-notes"/);
    assert.match(project, /"repository": "acme\/acme-notes"/);
    assert.match(project, /"apiUrl": "https:\/\/api\.acme\.dev"/);
    assert.equal(project.includes('"webUrl": "https://notes.acme.dev"'), platform !== "mobile");
    assert.doesNotMatch(project, /wizard-factory|ralamo/i);
    assert.equal(isPresent(".github/workflows/sre.yml"), true);

    const packageJson = read("package.json");
    const compose = read("compose.yaml");
    const railway = read(".railway/railway.ts");

    assert.match(packageJson, /"name": "acme-notes"/);
    assert.match(compose, /^name: acme-notes$/m);
    assert.match(railway, /github\("acme\/acme-notes",/);
    assert.match(railway, /export const appName = "acme-notes";/);
    assert.match(railway, /const apiHost = "api\.acme\.dev";/);

    if (webHost === undefined) {
      assert.doesNotMatch(railway, /webHost|service\("web"/);
    } else {
      assert.match(railway, /const webHost = "notes\.acme\.dev";/);
    }

    assert.doesNotMatch([packageJson, compose, railway].join("\n"), /Wizard-Factory|wizard-factory|wizard\.ralamo\.app|wizardapi\.ralamo\.app/);

    assert.doesNotMatch(packageJson, /new-app/);
    assert.doesNotMatch(read("tools/package.json"), /new-app/);
    assert.doesNotMatch(read("README.md"), /new-app|Wizard-Factory/);
    assert.equal(isPresent("tools/src/newApp"), false);
    assert.equal(isPresent("todo.txt"), false);
    assert.equal(isPresent(".env"), false);
    assert.equal(isPresent(".github/workflows/mobile-recording.yml"), false);

    removed.forEach((path) => {
      assert.equal(isPresent(path), false, `${path} should be removed`);
    });
    kept.forEach((path) => {
      assert.equal(isPresent(path), true, `${path} should be kept`);
    });

    staleIn.forEach((file) => {
      assert.doesNotMatch(read(file), stale, `${file} still references the removed platform`);
    });

    if (platform !== "web") {
      const appJson = read("mobile-presentation/app.json");

      assert.match(appJson, /"name": "acme-notes"/);
      assert.match(appJson, /"slug": "acme-notes"/);
      assert.match(appJson, /"bundleIdentifier": "com\.acme\.acme-notes"/);
      assert.match(appJson, /"projectId": "11111111-2222-4333-8444-555555555555"/);
      [appJson, ...["credentials", "queueOffline", "signUp", "syncAfterSignIn"].map((flow) => read(`mobile-presentation/e2e/${flow}.yaml`))].forEach(
        (text) => {
          assert.doesNotMatch(text, /wizardfactory|Wizard Factory|wizard-factory/);
        },
      );
      assert.match(read("mobile-presentation/.env"), /^EXPO_PUBLIC_API_URL=https:\/\/api\.acme\.dev$/m);

      const easJson = read("mobile-presentation/eas.json");

      assert.equal(easJson.match(/"EXPO_PUBLIC_API_URL": "https:\/\/api\.acme\.dev"/g)?.length, 3);
      assert.doesNotMatch(easJson, /wizardapi|ascAppId/);
    }

    execFileSync("pnpm", ["install"], { cwd: targetDir, stdio: "inherit" });
    ["check:tsconfig", "typecheck", "lint", "format:check", "sherif", "knip", "depcruise"].forEach((script) => {
      execFileSync("pnpm", ["run", script], { cwd: targetDir, stdio: "inherit" });
    });
  });
});
