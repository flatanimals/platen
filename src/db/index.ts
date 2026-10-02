import { drizzle } from "drizzle-orm/postgres-js";
import { createPgClient } from "./connection";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL!;

const client = createPgClient(connectionString);
export const db = drizzle(client, { schema });
