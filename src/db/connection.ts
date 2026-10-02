import postgres from "postgres";

/**
 * Every Platen connection runs with TimeZone=UTC.
 *
 * Timestamp columns are `timestamp without time zone` filled by now(), and
 * drizzle reads them back as UTC. If the server or database default TimeZone
 * is anything else (e.g. America/New_York), now() stores local wall time and
 * every time comes back hours off. Forcing the session TimeZone per
 * connection makes that independent of server/database settings.
 *
 * Use createPgClient() for every postgres.js client (app, worker, scripts,
 * seeds, e2e helpers) and withUtcTimeZone() for URL-only consumers such as
 * drizzle-kit. src/db/connection.test.ts fails if a raw postgres() call
 * appears anywhere else.
 */
export const SESSION_TIME_ZONE = "UTC";

type Options = postgres.Options<Record<string, postgres.PostgresType>>;

/**
 * Sets TimeZone=UTC in the URL's query string (postgres.js sends unknown query
 * params as startup parameters, and they take precedence over `connection`).
 * Any other timezone param in the URL is replaced.
 */
export function withUtcTimeZone(url: string): string {
  // Unset/unparseable URL (e.g. DATABASE_URL missing in a unit test that
  // imports @/db): leave it alone; createPgClient still sets the option and
  // the connection fails on first use as before.
  if (!url) return url;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return url;
  }
  for (const key of Array.from(u.searchParams.keys())) {
    if (key.toLowerCase() === "timezone") u.searchParams.delete(key);
  }
  u.searchParams.set("TimeZone", SESSION_TIME_ZONE);
  return u.toString();
}

export function createPgClient(url: string | undefined, options: Options = {}) {
  const opts: Options = {
    ...options,
    connection: { ...options.connection, TimeZone: SESSION_TIME_ZONE },
  };
  return url ? postgres(withUtcTimeZone(url), opts) : postgres(opts);
}
