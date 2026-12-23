import { type Api, apiFor, fieldOf, listOf, type Outcome, report, requiredEnv } from "./grafanaApi.ts";

const apps = (process.env["SRE_APPS"] ?? "")
  .split(",")
  .map((app) => app.trim())
  .filter((app) => app !== "");
const sreUrl = process.env["SRE_URL"] ?? "";
const sreToken = process.env["SRE_GRAFANA_TOKEN"] ?? "";

const upsert = async (grafana: Api, existing: readonly unknown[], uid: string, type: string, settings: object): Promise<Outcome<unknown>> => {
  const body = { uid, name: uid, type, settings };

  return existing.some((point) => fieldOf(point, "uid") === uid)
    ? grafana("PUT", `/api/v1/provisioning/contact-points/${uid}`, body)
    : grafana("POST", "/api/v1/provisioning/contact-points", body);
};

const apply = async ([grafanaUrl, saToken, alertEmail]: readonly string[]): Promise<Outcome<unknown>> => {
  if (
    apps.length > 0 &&
    (apps.some((app) => !/^[a-z0-9-]+$/.test(app)) || !URL.canParse(sreUrl) || new URL(sreUrl).protocol !== "https:" || sreToken === "")
  ) {
    return { isOk: false, error: "Check SRE_APPS, HTTPS SRE_URL and SRE_GRAFANA_TOKEN." };
  }

  const grafana = apiFor(grafanaUrl ?? "", saToken ?? "");
  const listed = await grafana("GET", "/api/v1/provisioning/contact-points");

  if (!listed.isOk) {
    return listed;
  }

  const points = listOf(listed.value);
  const email = await upsert(grafana, points, "email", "email", { addresses: alertEmail });

  if (!email.isOk) {
    return email;
  }

  if (apps.length > 0) {
    const webhook = await upsert(grafana, points, "wizard-sre", "webhook", {
      url: new URL("/v1/grafana", sreUrl).href,
      authorization_scheme: "Bearer",
      authorization_credentials: sreToken,
    });

    if (!webhook.isOk) {
      return { isOk: false, error: "Could not configure the Wizard SRE webhook." };
    }
  }

  return grafana("PUT", "/api/v1/provisioning/policies", {
    receiver: "email",
    group_by: ["grafana_folder", "alertname", "app"],
    routes: apps.map((app) => ({ receiver: "wizard-sre", object_matchers: [["app", "=", app]] })),
  });
};

const env = requiredEnv(["GRAFANA_URL", "GRAFANA_SA_TOKEN", "ALERT_EMAIL"]);
const result = env.isOk ? await apply(env.value) : env;

report(result.isOk ? `Applied alert routing with email as default and ${String(apps.length)} Wizard SRE apps.` : result.error);
process.exitCode = result.isOk ? 0 : 1;
