/**
 * Tenant wording (#49, docs/brand/11). A tenant's skin is set on the
 * `accounts` row and applies across the whole tenant. Distributors print for
 * "accounts" (retail doors); Shopify merchants print for their own "stores"
 * (Shopify Locations). Same records underneath (`customers` / `retails`);
 * only the words change.
 */
export type Skin = "distributor" | "retailer";

export interface Terms {
  accounts: string;
  account: string;
  noAccountLinked: string;
  accountLower: string;
  addAccount: string;
  accountName: string;
  accountsSubtitle: string;
  newAccountSubtitle: string;
  projectPicker: string;
  noAccountOption: string;
  projectPricingNote: string;
  accountPrices: string;
  newAccount: string;
  editAccount: string;
  createAccount: string;
  accountDetails: string;
  setAccountPrices: string;
  accountPricesHint: string;
  noAccountPrices: string;
  accountPriceLabel: string;
  priceTag: string;
  projectPickerHelp: string;
  missingPrice: string;
  setPricesFor: string;
  backToAccount: string;
  /** Per-store price overrides. Retailers have none (Fletch, Q3). */
  storePricing: boolean;
  /** Footnote under the Print changed store picker (#55). */
  pickerFootnote: string;
  pickerNoneOption: string;
  /** "Recent imports" card on /dashboard/import (#55 history, docs/brand/14 §4). */
  historyEmpty: string;
  historyFootnote: string;
}

const DISTRIBUTOR: Terms = {
  accounts: "Accounts",
  account: "Account",
  noAccountLinked: "no account linked",
  accountLower: "account",
  addAccount: "Add Account",
  accountName: "Account Name",
  accountsSubtitle: "Retail doors you serve",
  newAccountSubtitle: "Add a retail door to your account list",
  projectPicker: "Account (retail door)",
  noAccountOption: "No account (use catalog prices)",
  projectPricingNote: "Tags will use account prices (door pricing) when available",
  accountPrices: "Account Prices",
  newAccount: "New Account",
  editAccount: "Edit Account",
  createAccount: "Create Account",
  accountDetails: "Account Details",
  setAccountPrices: "Set Account Prices",
  accountPricesHint: "Door-specific pricing for this account",
  noAccountPrices: "No account prices set.",
  accountPriceLabel: "Account price",
  priceTag: "(door price)",
  projectPickerHelp: "Link to an account to use their door-specific prices for tags.",
  missingPrice: "missing door price",
  setPricesFor: "Set door-specific prices for",
  backToAccount: "Back to Account",
  storePricing: true,
  pickerFootnote: "Prices shown are catalog prices. If the account has its own door price for an item, that price prints and the row is marked.",
  pickerNoneOption: "No account (catalog prices)",
  historyEmpty: "No imports yet. Your price book imports will show up here.",
  historyFootnote: "Platen keeps your last 10 imports.",
};

const RETAILER: Terms = {
  accounts: "Stores",
  account: "Store",
  noAccountLinked: "no store linked",
  accountLower: "store",
  addAccount: "Add Store",
  accountName: "Store Name",
  accountsSubtitle: "Your store locations",
  newAccountSubtitle: "Add a store location",
  projectPicker: "Store",
  noAccountOption: "No store (use catalog prices)",
  projectPricingNote: "Tags will use this store's prices when set",
  accountPrices: "Store Prices",
  newAccount: "New Store",
  editAccount: "Edit Store",
  createAccount: "Create Store",
  accountDetails: "Store Details",
  setAccountPrices: "Set Store Prices",
  accountPricesHint: "Prices for this store only",
  noAccountPrices: "No store prices set.",
  accountPriceLabel: "Store price",
  priceTag: "(store price)",
  projectPickerHelp: "Pick the store these tags are for. Prices come from your catalog.",
  missingPrice: "missing store price",
  setPricesFor: "Set store prices for",
  backToAccount: "Back to Store",
  storePricing: false,
  pickerFootnote: "Prices are the same across stores in this version.",
  pickerNoneOption: "All stores (no store label)",
  historyEmpty: "No imports yet. Your product exports will show up here.",
  historyFootnote: "Platen keeps your last 10 imports.",
};

export function terms(skin: Skin | string | null | undefined): Terms {
  return skin === "retailer" ? RETAILER : DISTRIBUTOR;
}
