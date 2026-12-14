import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

type AppInputs = Readonly<{ name: string; owner: string; webHost: string; apiHost: string }>;

type Edit = Readonly<{ file: string; from: string; to: string }>;

const removedPaths = ["tools/src/newApp", ".github/workflows/mobile-recording.yml"];

const mobileE2eFiles = ["credentials.yaml", "queueOffline.yaml", "signUp.yaml", "syncAfterSignIn.yaml", "run.sh"].map(
  (file) => `mobile-presentation/e2e/${file}`,
);

const bundleIdPart = (value: string): string => value.toLowerCase().replace(/[^a-z0-9-]/g, "");

const edits = ({ name, owner, webHost, apiHost }: AppInputs): readonly Edit[] => {
  const bundleId = `com.${bundleIdPart(owner)}.${bundleIdPart(name)}`;

  return [
    { file: "package.json", from: '"name": "wizard",', to: `"name": "${name}",` },
    { file: "package.json", from: '\n    "new-app": "pnpm --filter @app/tools new-app",', to: "" },
    { file: "tools/package.json", from: '\n    "new-app": "node --experimental-strip-types src/newApp/newApp.ts",', to: "" },
    { file: "compose.yaml", from: "name: wizard-factory\n", to: `name: ${name}\n` },
    { file: ".railway/railway.ts", from: 'github("ralamo33/Wizard-Factory",', to: `github("${owner}/${name}",` },
    { file: ".railway/railway.ts", from: 'project("wizard-factory",', to: `project("${name}",` },
    { file: ".railway/railway.ts", from: 'const webHost = "wizard.ralamo.app";', to: `const webHost = "${webHost}";` },
    { file: ".railway/railway.ts", from: 'const apiHost = "wizardapi.ralamo.app";', to: `const apiHost = "${apiHost}";` },
    { file: "README.md", from: "# Wizard-Factory\n", to: `# ${name}\n` },
    { file: "README.md", from: "(tsconfig checks, `new-app`)", to: "(tsconfig checks)           " },
    {
      file: "README.md",
      from: [
        "## Create a new app",
        "",
        "```sh",
        "pnpm new-app            # add --dry-run to stop before creating the GitHub repo and Railway project",
        "```",
        "",
        "It asks for the app name, parent domain, web and API subdomains, GitHub owner and repo visibility, copies the committed tree to `~/Workspace/<name>`, renames it, runs install, lint and typecheck, then creates the GitHub repo and the Railway project with its secrets, asks for a Railway project token and stores it as `RAILWAY_TOKEN` in the repo's `prod` GitHub environment, then adds the custom domains and creates their DNS records in Cloudflare.",
        "",
        "It requires `CLOUDFLARE_API_TOKEN`, a Cloudflare API token with Zone → DNS → Edit on the parent domain's zone; add `export CLOUDFLARE_API_TOKEN=...` to `~/.bashrc`.",
        "",
        "",
      ].join("\n"),
      to: "",
    },
    { file: "CLAUDE.md", from: "# Wizard-Factory\n", to: `# ${name}\n` },
    { file: "mobile-presentation/app.json", from: '"name": "Wizard Factory"', to: `"name": "${name}"` },
    { file: "mobile-presentation/app.json", from: '"slug": "wizard-factory"', to: `"slug": "${name}"` },
    { file: "mobile-presentation/app.json", from: '"bundleIdentifier": "com.wizardfactory.mobile"', to: `"bundleIdentifier": "${bundleId}"` },
    ...mobileE2eFiles.map((file) => ({ file, from: "com.wizardfactory.mobile", to: bundleId })),
  ];
};

const applyEdits = (targetDir: string, list: readonly Edit[]): readonly string[] => {
  const results = [...new Set(list.map(({ file }) => file))].map((file) => {
    const fileEdits = list.filter((edit) => edit.file === file);
    const original = readFileSync(join(targetDir, file), "utf8");

    return {
      file,
      text: fileEdits.reduce((text, { from, to }) => text.replace(from, () => to), original),
      missing: fileEdits.filter(({ from }) => !original.includes(from)).map(({ from }) => `${file}: ${from.trim()}`),
    };
  });
  const missing = results.flatMap((result) => result.missing);

  if (missing.length === 0) {
    results.forEach(({ file, text }) => {
      writeFileSync(join(targetDir, file), text);
    });
  }

  return missing;
};

const git = (targetDir: string, args: readonly string[]): void => {
  execFileSync("git", ["-C", targetDir, ...args]);
};

export const copyApp = (inputs: AppInputs, sourceRepo: string, targetDir: string): readonly string[] => {
  mkdirSync(targetDir, { recursive: true });
  execFileSync("tar", ["-x", "-C", targetDir], { input: execFileSync("git", ["-C", sourceRepo, "archive", "HEAD"], { maxBuffer: 2 ** 30 }) });
  removedPaths.forEach((path) => {
    rmSync(join(targetDir, path), { recursive: true });
  });

  const missing = applyEdits(targetDir, edits(inputs));

  if (missing.length === 0) {
    writeFileSync(join(targetDir, "mobile-presentation/.env"), `EXPO_PUBLIC_API_URL=https://${inputs.apiHost}\n`);
    git(targetDir, ["init", "--quiet", "--initial-branch", "main"]);
    git(targetDir, ["add", "--all"]);
    git(targetDir, ["commit", "--quiet", "--message", "Initial commit"]);
  }

  return missing;
};
