import { apiHost, appName, webHost } from "../.railway/railway.ts";
import { type Api, apiFor, fieldOf, listOf, type Outcome, report, requiredEnv } from "./grafanaApi.ts";

type Check = Readonly<{ job: string; target: string }>;

type Datasources = Readonly<{ logs: string; metrics: string }>;

type Stack = Datasources & Readonly<{ synthetics: string }>;

const isDryRun = process.argv.includes("--dry-run");
const checks: readonly Check[] = [
  { job: `${appName}-web`, target: `https://${webHost}` },
  { job: `${appName}-api`, target: `https://${apiHost}/health` },
];
const preferredProbes = ["NorthVirginia", "Oregon"];
const apiLogs = `{service_namespace="${appName}", service_name="api"}`;

const lokiQuery = (refId: string, datasourceUid: string, expr: string): object => ({
  refId,
  datasourceUid,
  relativeTimeRange: { from: 600, to: 0 },
  model: { refId, expr, queryType: "instant" },
});

const expression = (refId: string, model: object): object => ({ refId, datasourceUid: "__expr__", model: { refId, ...model } });

const rule = (key: string, title: string, forDuration: string, data: readonly object[]): object => ({
  uid: `${appName}-${key}`.slice(0, 40),
  title,
  condition: "C",
  data,
  for: forDuration,
  noDataState: "OK",
  execErrState: "Error",
  labels: { app: appName },
  annotations: { summary: `${appName}: ${title}` },
});

const rules = ({ logs, metrics }: Datasources): readonly object[] => [
  rule("down", "Site is down", "2m", [
    {
      refId: "A",
      datasourceUid: metrics,
      relativeTimeRange: { from: 300, to: 0 },
      model: { refId: "A", expr: `count by (job) (probe_success{job=~"${appName}-(web|api)"} == 0)`, instant: true },
    },
    expression("B", { type: "reduce", expression: "A", reducer: "last" }),
    expression("C", { type: "threshold", expression: "B", conditions: [{ evaluator: { type: "gt", params: [1] } }] }),
  ]),
  rule("failing", "More than 5% of requests are failing", "5m", [
    lokiQuery("A", logs, `sum(count_over_time(${apiLogs} | detected_level="error" [10m]))`),
    lokiQuery("B", logs, `sum(count_over_time(${apiLogs} [10m]))`),
    expression("RA", { type: "reduce", expression: "A", reducer: "last" }),
    expression("RB", { type: "reduce", expression: "B", reducer: "last" }),
    expression("C", { type: "math", expression: "$RA / $RB > 0.05 && $RB >= 20" }),
  ]),
  rule("slow", "Slowest 5% of requests take over a second", "5m", [
    lokiQuery("A", logs, `max(quantile_over_time(0.95, ${apiLogs} | unwrap durationMs [10m]))`),
    expression("B", { type: "reduce", expression: "A", reducer: "last" }),
    expression("C", { type: "threshold", expression: "B", conditions: [{ evaluator: { type: "gt", params: [1000] } }] }),
  ]),
];

const checkBody = (check: Check, probes: readonly number[]): object => ({
  ...check,
  frequency: 180_000,
  timeout: 10_000,
  enabled: true,
  probes,
  labels: [{ name: "app", value: appName }],
  settings: { http: { method: "GET", ipVersion: "V4", failIfNotSSL: true } },
  basicMetricsOnly: true,
  alertSensitivity: "none",
});

const stackOf = async (grafana: Api): Promise<Outcome<Stack>> => {
  const listed = await grafana("GET", "/api/datasources");

  if (!listed.isOk) {
    return listed;
  }

  const source = listOf(listed.value).find((found) => fieldOf(found, "type") === "synthetic-monitoring-datasource");
  const synthetics = fieldOf(source, "uid");
  const logs = fieldOf(fieldOf(fieldOf(source, "jsonData"), "logs"), "uid");
  const metrics = fieldOf(fieldOf(fieldOf(source, "jsonData"), "metrics"), "uid");

  return typeof synthetics === "string" && typeof logs === "string" && typeof metrics === "string"
    ? { isOk: true, value: { logs, metrics, synthetics } }
    : { isOk: false, error: "Could not find the Synthetic Monitoring datasource; open Synthetics in Grafana once to set it up." };
};

const ensureFolder = async (grafana: Api): Promise<Outcome<unknown>> => {
  const found = await grafana("GET", `/api/folders/${appName}`);

  return found.isOk ? found : grafana("POST", "/api/folders", { uid: appName, title: appName });
};

const probeIds = (all: readonly unknown[]): readonly number[] => {
  const publicProbes = all.filter((probe) => fieldOf(probe, "public") === true);
  const preferred = publicProbes.filter((probe) => preferredProbes.includes(String(fieldOf(probe, "name"))));

  return (preferred.length > 0 ? preferred : publicProbes.slice(0, preferredProbes.length)).map((probe) => Number(fieldOf(probe, "id")));
};

const upsertCheck = async (synthetics: Api, existing: readonly unknown[], body: object, check: Check): Promise<Outcome<unknown>> => {
  const match = existing.find((found) => fieldOf(found, "job") === check.job && fieldOf(found, "target") === check.target);

  return match === undefined
    ? synthetics("POST", "/check/add", body)
    : synthetics("POST", "/check/update", { ...body, id: fieldOf(match, "id"), tenantId: fieldOf(match, "tenantId") });
};

const ensureChecks = async (synthetics: Api): Promise<Outcome<unknown>> => {
  const [probes, existing] = await Promise.all([synthetics("GET", "/probe/list"), synthetics("GET", "/check/list")]);

  if (!probes.isOk) {
    return probes;
  }

  if (!existing.isOk) {
    return existing;
  }

  const results = await Promise.all(
    checks.map(async (check) => upsertCheck(synthetics, listOf(existing.value), checkBody(check, probeIds(listOf(probes.value))), check)),
  );

  return results.find((result) => !result.isOk) ?? { isOk: true, value: results };
};

const apply = async ([rawGrafanaUrl, saToken]: readonly string[]): Promise<Outcome<unknown>> => {
  const grafanaUrl = (rawGrafanaUrl ?? "").replace(/\/+$/, "");
  const grafana = apiFor(grafanaUrl, saToken ?? "");
  const stack = await stackOf(grafana);

  if (!stack.isOk) {
    return stack;
  }

  const folder = await ensureFolder(grafana);

  if (!folder.isOk) {
    return folder;
  }

  const group = await grafana("PUT", `/api/v1/provisioning/folder/${appName}/rule-groups/${appName}`, {
    title: appName,
    folderUid: appName,
    interval: 60,
    rules: rules(stack.value),
  });

  return group.isOk ? ensureChecks(apiFor(`${grafanaUrl}/api/datasources/proxy/uid/${stack.value.synthetics}/sm`, saToken ?? "")) : group;
};

const main = async (): Promise<number> => {
  if (isDryRun) {
    report(
      JSON.stringify(
        { checks: checks.map((check) => checkBody(check, [])), rules: rules({ logs: "<loki>", metrics: "<prometheus>" }) },
        undefined,
        2,
      ),
    );

    return 0;
  }

  const env = requiredEnv(["GRAFANA_URL", "GRAFANA_SA_TOKEN"]);
  const result = env.isOk ? await apply(env.value) : env;

  report(result.isOk ? `Applied ${appName}'s Grafana alert rules and uptime checks.` : result.error);

  return result.isOk ? 0 : 1;
};

process.exitCode = await main();
