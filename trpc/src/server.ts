import { allowedOriginsFrom } from "./allowedOrigins.ts";
import { createApiServer } from "./apiServer.ts";
import { createLogger } from "./logger.ts";

createApiServer(allowedOriginsFrom(process.env["WEB_ORIGIN"]), createLogger()).listen(Number(process.env["API_PORT"] ?? "3000"), "::");
