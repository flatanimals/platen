import type { Skin } from "./terms";

export type EmptyStateAction = { label: string; href: string };

export type EmptyStateCopy = {
  title: string;
  body: string;
  primary: EmptyStateAction;
  secondary?: EmptyStateAction;
};

export type EmptyScreen = "items" | "brands" | "projects" | "accounts" | "dashboard";

const IMPORT: EmptyStateAction = { label: "Import a CSV", href: "/dashboard/import" };

/**
 * Copy for every first-run empty screen (docs/brand/13-onboarding-empty-states.md).
 * Order of play: catalog in (CSV is fastest) -> project -> preview -> PDF.
 * Neutral wording so it reads right for distributors and Shopify stores alike.
 */
export function emptyStateCopy(screen: EmptyScreen, opts: { hasCatalog?: boolean; skin?: Skin } = {}): EmptyStateCopy {
  switch (screen) {
    case "items":
      return {
        title: "No products yet",
        body: "Tags print from your catalog. Importing a CSV is the fastest way in, including a Shopify product export.",
        primary: IMPORT,
        secondary: { label: "Add one product by hand", href: "/dashboard/items/new" },
      };
    case "brands":
      return {
        title: "No brands yet",
        body: "Brands group your products, and a CSV import creates them for you.",
        primary: IMPORT,
        secondary: { label: "Add a brand by hand", href: "/dashboard/brands/new" },
      };
    case "projects":
      return opts.hasCatalog
        ? {
            title: "No print runs yet",
            body: "A project is one print run: pick products, preview the sheet, download the PDF.",
            primary: { label: "Start a project", href: "/dashboard/projects/new" },
          }
        : {
            title: "No print runs yet",
            body: "Get your products in first, then start a project to preview and print tags.",
            primary: IMPORT,
            secondary: { label: "Start an empty project", href: "/dashboard/projects/new" },
          };
    case "accounts":
      return opts.skin === "retailer"
        ? {
            title: "No stores yet",
            body: "Add the stores you print tags for. Every store uses your catalog prices.",
            primary: { label: "Add a store", href: "/dashboard/customers/new" },
          }
        : {
            title: "No accounts yet",
            body: "Accounts are the stores you print for. Add one to give it its own prices; catalog prices work without one.",
            primary: { label: "Add an account", href: "/dashboard/customers/new" },
          };
    case "dashboard":
      return {
        title: "Let's print your first sheet",
        body: "Bring in your catalog, start a project, preview, then download a print-ready PDF.",
        primary: IMPORT,
        secondary: { label: "Add one product by hand", href: "/dashboard/items/new" },
      };
  }
}
