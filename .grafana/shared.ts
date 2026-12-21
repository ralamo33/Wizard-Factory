import { type Api, apiFor, fieldOf, listOf, type Outcome, report, requiredEnv } from "./grafanaApi.ts";

const contactPointUid = "email";

const upsertContactPoint = async (grafana: Api, addresses: string): Promise<Outcome<unknown>> => {
  const listed = await grafana("GET", "/api/v1/provisioning/contact-points");

  if (!listed.isOk) {
    return listed;
  }

  const body = { uid: contactPointUid, name: contactPointUid, type: "email", settings: { addresses } };
  const hasContactPoint = listOf(listed.value).some((point) => fieldOf(point, "uid") === contactPointUid);

  return hasContactPoint
    ? grafana("PUT", `/api/v1/provisioning/contact-points/${contactPointUid}`, body)
    : grafana("POST", "/api/v1/provisioning/contact-points", body);
};

const apply = async ([grafanaUrl, saToken, alertEmail]: readonly string[]): Promise<Outcome<unknown>> => {
  const grafana = apiFor(grafanaUrl ?? "", saToken ?? "");
  const contactPoint = await upsertContactPoint(grafana, alertEmail ?? "");

  return contactPoint.isOk
    ? grafana("PUT", "/api/v1/provisioning/policies", { receiver: contactPointUid, group_by: ["grafana_folder", "alertname", "app"] })
    : contactPoint;
};

const env = requiredEnv(["GRAFANA_URL", "GRAFANA_SA_TOKEN", "ALERT_EMAIL"]);
const result = env.isOk ? await apply(env.value) : env;

report(result.isOk ? "Every app's alerts now email ALERT_EMAIL." : result.error);
process.exitCode = result.isOk ? 0 : 1;
