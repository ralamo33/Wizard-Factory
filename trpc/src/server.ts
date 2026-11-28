import { allowedOriginsFrom } from "./allowedOrigins.ts";
import { createApiServer } from "./apiServer.ts";

createApiServer(allowedOriginsFrom(process.env["WEB_ORIGIN"])).listen(Number(process.env["API_PORT"] ?? "3000"), "::");
