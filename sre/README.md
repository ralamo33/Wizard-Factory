# Wizard SRE

Review [project.json](project.json) before onboarding. The ID matches Railway's app name and the Grafana `app` label. Use HTTPS origins, omit `webUrl` for API-only deployments and express availability as a fraction. The starter targets are 99.9% availability and 1500 ms latency. Update the incident runbook and business invariants as the app changes. Keep credentials out of this file.

## Registration

The factory reads `SRE_URL` (the HTTPS origin of Wizard SRE) and `SRE_REGISTRATION_TOKEN` from its local `.env`. When configured, `pnpm new-app` registers the generated project in Observe mode after creating DNS records. Dry runs skip registration. For existing apps, or to retry a failed registration, run the following from a trusted checkout with those credentials and GitHub CLI access to the target repository's `prod` environment.

```sh
pnpm sre:register
# Or register another checkout from the factory
pnpm sre:register /path/to/app owner/app
```

Registration writes the project-specific `SRE_EVENT_TOKEN` secret and `SRE_URL` variable to GitHub's `prod` environment. The shared registration credential stays with the operator. Select autonomy on the SRE service. The [workflow](../.github/workflows/sre.yml) syncs changes to this file's sibling `project.json` on main and forwards terminal Railway production deployment statuses, keyed by GitHub deployment status ID. Re-run a failed delivery from GitHub Actions.

## Shared Grafana routing

The stack administrator maintains one complete comma-separated `SRE_APPS` list of enrolled project IDs. After validating the service and its notification channels, set that list, `SRE_URL` and `SRE_GRAFANA_TOKEN` alongside `GRAFANA_URL`, `GRAFANA_SA_TOKEN` and `ALERT_EMAIL` in the administrator checkout. Run `pnpm grafana:shared` once there. This replaces the account-wide notification policy. Alerts for listed apps go to the authenticated Wizard SRE webhook. All other alerts go to the existing email receiver. An empty list restores email routing for every app. Repeat after changing the list or rotating the webhook credential.
