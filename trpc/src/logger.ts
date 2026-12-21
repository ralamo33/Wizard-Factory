import { type DestinationStream, pino, type TransportTargetOptions } from "pino";

export type LogLevel = "debug" | "info" | "warn" | "error";

export type WriteLog = (level: LogLevel, fields: object) => void;

const defaultLevel: LogLevel = (["debug", "info", "warn", "error"] as const).find((known) => known === process.env["LOG_LEVEL"]) ?? "info";

const definedOnly = (entries: readonly (readonly [string, string | undefined])[]): object =>
  Object.fromEntries(entries.filter(([, value]) => value !== undefined && value !== ""));

const resourceAttributes = (): object =>
  definedOnly([
    ["service.name", process.env["OTEL_SERVICE_NAME"] ?? "api"],
    ["service.namespace", process.env["APP_NAME"]],
    ["deployment.environment", process.env["RAILWAY_ENVIRONMENT_NAME"]],
  ]);

const otlpTarget = (level: LogLevel): readonly TransportTargetOptions[] =>
  (process.env["OTEL_EXPORTER_OTLP_ENDPOINT"] ?? "") === ""
    ? []
    : [{ target: "pino-opentelemetry-transport", level, options: { resourceAttributes: resourceAttributes() } }];

const productionDestination = (level: LogLevel): DestinationStream =>
  pino.transport({ targets: [{ target: "pino/file", level, options: { destination: 1 } }, ...otlpTarget(level)] });

export const createLogger = (level: LogLevel = defaultLevel, destination: DestinationStream = productionDestination(level)): WriteLog => {
  const logger = pino(
    {
      level,
      base: {},
      serializers: { err: pino.stdSerializers.errWithCause },
      redact: ["cookie", "authorization", "password", "token", "*.cookie", "*.authorization", "*.password", "*.token"],
    },
    destination,
  );

  return (at, fields) => {
    logger[at](fields);
  };
};
