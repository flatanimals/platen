/**
 * "Report a problem" link (deploy plan, Support). A mailto to support@ with the
 * tenant, the user, the page and the last import filled in, so it needs no
 * email code and starts working once support@ forwarding is live.
 */

export const DEFAULT_SUPPORT_EMAIL = "support@goplaten.com";

export type LastImportContext = {
  id: string;
  fileName: string | null;
  format: string;
  createdAt: Date;
  itemsCreated: number;
  itemsUpdated: number;
  pricesChanged: number;
};

export type ReportContext = {
  supportEmail?: string | null;
  tenantName: string | null;
  accountId: string;
  userEmail: string | null;
  page: string;
  lastImport: LastImportContext | null;
};

const ET = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

export function formatEt(d: Date): string {
  return ET.format(d);
}

export function reportSubject(tenantName: string | null): string {
  return tenantName ? `Problem report: ${tenantName}` : "Problem report";
}

export function reportBody(ctx: ReportContext): string {
  const lines = [
    "What happened?",
    "",
    "",
    "What did you expect?",
    "",
    "",
    "---",
    "Please keep the details below. They help us find the problem.",
    `Tenant: ${ctx.tenantName ?? "unknown"} (${ctx.accountId})`,
    `User: ${ctx.userEmail ?? "unknown"}`,
    `Page: ${ctx.page}`,
  ];
  if (ctx.lastImport) {
    const i = ctx.lastImport;
    lines.push(
      `Last import: ${i.fileName ?? "unnamed file"} (${i.format}), ${formatEt(i.createdAt)}`,
      `Import result: ${i.itemsCreated} new, ${i.itemsUpdated} updated, ${i.pricesChanged} prices changed`,
      `Import id: ${i.id}`,
    );
  } else {
    lines.push("Last import: none");
  }
  return lines.join("\n");
}

export function reportMailto(ctx: ReportContext): string {
  const to = ctx.supportEmail?.trim() || DEFAULT_SUPPORT_EMAIL;
  const params = `subject=${encodeURIComponent(reportSubject(ctx.tenantName))}&body=${encodeURIComponent(reportBody(ctx))}`;
  return `mailto:${to}?${params}`;
}
