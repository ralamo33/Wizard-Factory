export type Outcome<T> = Readonly<{ isOk: true; value: T }> | Readonly<{ isOk: false; error: string }>;

export type Zone = Readonly<{ id: string; name: string }>;

type DnsRecord = Readonly<{ type: "CNAME" | "TXT"; name: string; content: string }>;

type RawRecord = Readonly<{ type: string; name: string; content: string }>;

const apiBase = "https://api.cloudflare.com/client/v4";

const fail = (error: string): Outcome<never> => ({ isOk: false, error });

const field = (value: unknown, key: string): unknown => (typeof value === "object" && value !== null ? Reflect.get(value, key) : undefined);

const text = (value: unknown): string => (typeof value === "string" ? value : "");

const items = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const errorMessage = (body: unknown): string => {
  const messages = items(field(body, "errors"))
    .map((error) => text(field(error, "message")))
    .filter((message) => message !== "");

  return messages.length === 0 ? "no error details" : messages.join("; ");
};

const call = async (token: string, path: string, body?: unknown): Promise<Outcome<unknown>> =>
  fetch(`${apiBase}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
    .then(async (response): Promise<unknown> => response.json())
    .then((json): Outcome<unknown> => (field(json, "success") === true ? { isOk: true, value: field(json, "result") } : fail(errorMessage(json))))
    .catch((error: unknown) => fail(error instanceof Error ? error.message : "request failed"));

const toZone = (zone: unknown): Zone => ({ id: text(field(zone, "id")), name: text(field(zone, "name")) });

const findZone = async (token: string, candidates: readonly string[]): Promise<Outcome<Zone | undefined>> => {
  const candidate = candidates.at(0);

  if (candidate === undefined) {
    return { isOk: true, value: undefined };
  }

  const found = await call(token, `/zones?name=${encodeURIComponent(candidate)}`);

  if (!found.isOk) {
    return found;
  }

  const zone = items(found.value).at(0);

  return zone === undefined ? findZone(token, candidates.slice(1)) : { isOk: true, value: toZone(zone) };
};

export const listZones = async (token: string): Promise<Outcome<readonly Zone[]>> => {
  const found = await call(token, "/zones?per_page=50");

  return found.isOk
    ? { isOk: true, value: items(found.value).map(toZone) }
    : fail(`Cloudflare zone lookup failed (check CLOUDFLARE_API_TOKEN): ${found.error}`);
};

export const resolveZone = async (token: string, parent: string): Promise<Outcome<Zone>> => {
  const labels = parent.split(".");
  const candidates = labels.slice(0, -1).map((_label, index) => labels.slice(index).join("."));
  const found = await findZone(token, candidates);

  if (!found.isOk) {
    return fail(`Cloudflare zone lookup failed (check CLOUDFLARE_API_TOKEN): ${found.error}`);
  }

  return found.value === undefined
    ? fail(`No Cloudflare zone found for ${parent} (tried ${candidates.join(", ")}). The token needs Zone → DNS → Edit on it.`)
    : { isOk: true, value: found.value };
};

const toFqdn = (name: string, zone: string): string => {
  if (name === "@" || name === "") {
    return zone;
  }

  return name === zone || name.endsWith(`.${zone}`) ? name : `${name}.${zone}`;
};

const formatRecord = ({ type, name, content }: RawRecord): string => `${type} ${name} -> ${content}`;

const isCreatable =
  (zone: string) =>
  (record: RawRecord): record is DnsRecord =>
    (record.type === "CNAME" || record.type === "TXT") && record.content !== "" && toFqdn(record.name, zone) === record.name;

export const recordsFromRailway = async (output: string, zone: Zone): Promise<Outcome<readonly DnsRecord[]>> => {
  const created: unknown = await new Response(output).json().catch(() => undefined);
  const status = field(field(created, "customDomainCreate"), "status");
  const dnsRecords = items(field(status, "dnsRecords"));
  const railwayZone = text(field(dnsRecords.at(0), "zone"));
  const relativeTo = railwayZone === "" ? zone.name : railwayZone;
  const routes = dnsRecords.map((record) => {
    const fqdn = text(field(record, "fqdn"));

    return {
      type: text(field(record, "recordType")).replace("DNS_RECORD_TYPE_", ""),
      name: fqdn === "" ? toFqdn(text(field(record, "hostlabel")), relativeTo) : fqdn,
      content: text(field(record, "requiredValue")),
    };
  });
  const host = text(field(status, "verificationDnsHost"));
  const token = text(field(status, "verificationToken")).replace(/^(railway-verify=)+/, "");
  const isVerified = field(status, "verified") === true || host === "" || token === "";
  const records = [...routes, ...(isVerified ? [] : [{ type: "TXT", name: toFqdn(host, relativeTo), content: `railway-verify=${token}` }])];
  const unusable = records.filter((record) => !isCreatable(zone.name)(record));

  if (routes.length === 0) {
    return fail("Railway returned no DNS records.");
  }

  return unusable.length === 0
    ? { isOk: true, value: records.filter(isCreatable(zone.name)) }
    : fail(`These records can't be created in Cloudflare zone ${zone.name}: ${unusable.map(formatRecord).join(", ")}`);
};

const normalize = (content: string): string => content.replace(/^"(.*)"$/, "$1").replace(/\.$/, "");

const ensureRecord = async (token: string, zone: Zone, record: DnsRecord): Promise<Outcome<string>> => {
  const path = `/zones/${zone.id}/dns_records`;
  const existing = await call(token, `${path}?type=${record.type}&name=${encodeURIComponent(record.name)}`);

  if (!existing.isOk) {
    return fail(`Could not look up ${formatRecord(record)}: ${existing.error}`);
  }

  const contents = items(existing.value).map((found) => text(field(found, "content")));

  if (contents.some((content) => normalize(content) === normalize(record.content))) {
    return { isOk: true, value: `Skipped ${formatRecord(record)} (already exists)` };
  }

  if (contents.length > 0) {
    return fail(`${record.type} ${record.name} already exists in Cloudflare with ${contents.join(", ")}; not overwriting it.`);
  }

  const created = await call(token, path, { ...record, ttl: 1, ...(record.type === "CNAME" ? { proxied: false } : {}) });

  return created.isOk ? { isOk: true, value: `Created ${formatRecord(record)}` } : fail(`Could not create ${formatRecord(record)}: ${created.error}`);
};

export const ensureRecords = async (
  token: string,
  zone: Zone,
  records: readonly DnsRecord[],
  report: (line: string) => void,
): Promise<Outcome<readonly string[]>> => {
  const [first, ...rest] = records;

  if (first === undefined) {
    return { isOk: true, value: [] };
  }

  const result = await ensureRecord(token, zone, first);

  if (!result.isOk) {
    return result;
  }

  report(result.value);

  const others = await ensureRecords(token, zone, rest, report);

  return others.isOk ? { isOk: true, value: [result.value, ...others.value] } : others;
};
