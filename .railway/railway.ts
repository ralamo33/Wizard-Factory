import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

const repo = github("ralamo33/Wizard-Factory", { branch: "main" });

const restartOnFailure = { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 3 } as const;

const workspaceManifests = ["/package.json", "/pnpm-lock.yaml", "/pnpm-workspace.yaml"];

export default defineRailway(() => {
  const db = postgres("Postgres");

  const api = service("api", {
    source: repo,
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile.api",
      watchPatterns: ["/Dockerfile.api", ...workspaceManifests, "/domain/**", "/store/**", "/service/**", "/trpc/**"],
    },
    preDeploy: "node --experimental-strip-types store/src/shared/deployDb.ts",
    healthcheck: "/health",
    deploy: restartOnFailure,
    env: {
      PORT: "3000",
      API_PORT: "3000",
      ADMIN_DATABASE_URL: db.env.DATABASE_URL,
      DATABASE_PASSWORD: preserve(),
      DATABASE_URL: "postgresql://app_user:${{DATABASE_PASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}",
      CLERK_JWT_KEY: preserve(),
      WEB_ORIGIN: "https://${{web.RAILWAY_PUBLIC_DOMAIN}}",
    },
  });

  const web = service("web", {
    source: repo,
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile.web",
      watchPatterns: ["/Dockerfile.web", "/docker/nginx.conf", ...workspaceManifests, "/tsconfig.base.json", "/domain/**", "/web/**"],
    },
    deploy: restartOnFailure,
    env: {
      PORT: "8080",
      VITE_CLERK_PUBLISHABLE_KEY: preserve(),
      VITE_API_URL: "https://${{api.RAILWAY_PUBLIC_DOMAIN}}",
    },
  });

  return project("wizard-factory", { resources: [db, api, web] });
});
