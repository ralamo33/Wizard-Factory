import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { copyApp } from "./copyApp.ts";

const sourceRepo = join(import.meta.dirname, "..", "..", "..");
const tempDir = mkdtempSync(join(tmpdir(), "new-app-"));
const targetDir = join(tempDir, "acme-notes");

after(() => {
  rmSync(tempDir, { recursive: true, force: true });
});

test("copyApp creates a renamed app that installs and typechecks", () => {
  const missing = copyApp({ name: "acme-notes", owner: "acme", webHost: "notes.acme.dev", apiHost: "api.acme.dev" }, sourceRepo, targetDir);
  const read = (file: string): string => readFileSync(join(targetDir, file), "utf8");
  const packageJson = read("package.json");
  const compose = read("compose.yaml");
  const railway = read(".railway/railway.ts");

  assert.deepEqual(missing, []);
  assert.match(packageJson, /"name": "acme-notes"/);
  assert.match(compose, /^name: acme-notes$/m);
  assert.match(railway, /github\("acme\/acme-notes",/);
  assert.match(railway, /project\("acme-notes",/);
  assert.match(railway, /const webHost = "notes\.acme\.dev";/);
  assert.match(railway, /const apiHost = "api\.acme\.dev";/);

  [packageJson, compose, railway].forEach((text) => {
    ["Wizard-Factory", "wizard-factory", "wizard.ralamo.app", "wizardapi.ralamo.app"].forEach((stale) => {
      assert.ok(!text.includes(stale), `${stale} is still present`);
    });
  });

  assert.doesNotMatch(packageJson, /new-app/);
  assert.doesNotMatch(read("tools/package.json"), /new-app/);
  assert.doesNotMatch(read("README.md"), /new-app|Wizard-Factory/);
  assert.equal(existsSync(join(targetDir, "tools/src/newApp")), false);
  assert.equal(existsSync(join(targetDir, "todo.txt")), false);
  assert.equal(existsSync(join(targetDir, ".env")), false);
  assert.equal(existsSync(join(targetDir, ".github/workflows/mobile-recording.yml")), false);

  const appJson = read("mobile-presentation/app.json");

  assert.match(appJson, /"name": "acme-notes"/);
  assert.match(appJson, /"slug": "acme-notes"/);
  assert.match(appJson, /"bundleIdentifier": "com\.acme\.acme-notes"/);
  [appJson, ...["credentials", "queueOffline", "signUp", "syncAfterSignIn"].map((flow) => read(`mobile-presentation/e2e/${flow}.yaml`))].forEach(
    (text) => {
      assert.doesNotMatch(text, /wizardfactory|Wizard Factory|wizard-factory/);
    },
  );
  assert.match(read("mobile-presentation/.env"), /^EXPO_PUBLIC_API_URL=https:\/\/api\.acme\.dev$/m);

  execFileSync("pnpm", ["install"], { cwd: targetDir, stdio: "inherit" });
  execFileSync("pnpm", ["run", "typecheck"], { cwd: targetDir, stdio: "inherit" });
});
