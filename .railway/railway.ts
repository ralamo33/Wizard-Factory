import { defineRailway, github, postgres, preserve, project, service } from "railway/iac";

export const appName = "wizard-factory";
export const webHost = "wizard.ralamo.app";
export const apiHost = "wizardapi.ralamo.app";

const repo = github("ralamo33/Wizard-Factory", { branch: "main", checkSuites: true });

const restartOnFailure = { restartPolicyType: "ON_FAILURE", restartPolicyMaxRetries: 3 } as const;

const workspaceManifests = ["/package.json", "/pnpm-lock.yaml", "/pnpm-workspace.yaml"];

export default defineRailway(() => {
  const db = postgres("Postgres");

  const api = service("api", {
    source: repo,
    build: {
      builder: "DOCKERFILE",
      dockerfilePath: "Dockerfile.api",
      watchPatterns: ["/Dockerfile.api", ...workspaceManifests, "/auth/**", "/domain/**", "/store/**", "/service/**", "/trpc/**"],
    },
    preDeploy: ["sh -c 'node --experimental-strip-types store/src/shared/deployDb.ts && node --experimental-strip-types auth/src/deployDb.ts'"],
    healthcheck: "/health",
    deploy: restartOnFailure,
    env: {
      PORT: "3000",
      API_PORT: "3000",
      ADMIN_DATABASE_URL: db.env.DATABASE_URL,
      DATABASE_PASSWORD: preserve(),
      DATABASE_URL: "postgresql://app_user:${{DATABASE_PASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}",
      AUTH_DATABASE_PASSWORD: preserve(),
      AUTH_DATABASE_URL: "postgresql://auth_user:${{AUTH_DATABASE_PASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}",
      JOBS_DATABASE_PASSWORD: preserve(),
      JOBS_DATABASE_URL: "postgresql://jobs_user:${{JOBS_DATABASE_PASSWORD}}@${{Postgres.PGHOST}}:${{Postgres.PGPORT}}/${{Postgres.PGDATABASE}}",
      BETTER_AUTH_SECRET: preserve(),
      BETTER_AUTH_URL: `https://${apiHost}`,
      WEB_ORIGIN: `https://${webHost}`,
      APP_NAME: appName,
      LOG_LEVEL: "info",
      OTEL_SERVICE_NAME: "api",
      OTEL_EXPORTER_OTLP_ENDPOINT: "https://otlp-gateway-prod-us-east-6.grafana.net/otlp",
      OTEL_EXPORTER_OTLP_PROTOCOL: "http/protobuf",
      OTEL_EXPORTER_OTLP_HEADERS: preserve(),
      AI_GATEWAY_URL: "https://gateway.ai.cloudflare.com/v1/3b41eba9fdd57e20f757b343d8659be6/ralamo-apps/compat",
      AI_WORKER_URL: "https://wizard-ai-gateway.wizard-ai-gateway.workers.dev",
      CLOUDFLARE_AI_GATEWAY_TOKEN: preserve(),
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
      VITE_API_URL: `https://${apiHost}`,
    },
  });

  return project(appName, { resources: [db, api, web] });
});
