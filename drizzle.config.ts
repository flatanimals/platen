import { defineConfig } from "drizzle-kit";
import { withUtcTimeZone } from "./src/db/connection";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // TimeZone=UTC per connection, like the app (src/db/connection.ts).
    url: process.env.DATABASE_URL ? withUtcTimeZone(process.env.DATABASE_URL) : "",
  },
});
