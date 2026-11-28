import { pgRole } from "drizzle-orm/pg-core";

export const authenticatedRole = pgRole("authenticated").existing();
