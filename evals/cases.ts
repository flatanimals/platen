/**
 * Golden dataset for catalog CSV import evals.
 *
 * All data is synthetic. Pack sizes, UPCs (4-prefix local range), brand names,
 * and prices are invented for beer-wholesale edge coverage — never real
 * customer catalogs or distributor exports.
 */

import type { EvalCase } from "./types";

const H =
  "manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description";

export const EVAL_CASES: EvalCase[] = [
  {
    id: "clean-distributor",
    name: "Clean distributor export",
    description: "Happy-path beer wholesaler price book: brands, packs, SKUs, prices, UPCs.",
    csv: `${H}
Valley Craft Brewing,Valley Craft,Regional craft,, , ,,Pale Ale,VC-PA-6PK,9.99,400000100001,Flagship pale
Valley Craft Brewing,Valley Craft,,6/12oz Bottles,6,btl,6-pack bottles,Pale Ale,VC-PA-6PK-B,9.99,400000100018,Flagship pale bottles
Hop Haven LLC,Hop Haven,IPA specialists,12/12oz Cans,12,can,12-pack cans,Hazy IPA,HH-HAZY-12,16.49,400000100025,New England style
`,
    expected: {
      canImport: true,
      skus: ["VC-PA-6PK", "VC-PA-6PK-B", "HH-HAZY-12"],
      items: [
        { sku: "VC-PA-6PK", name: "Pale Ale", price: "9.99", brand: "Valley Craft", upc: "400000100001" },
        { sku: "VC-PA-6PK-B", name: "Pale Ale", price: "9.99", package: "6/12oz Bottles", upc: "400000100018" },
        { sku: "HH-HAZY-12", price: "16.49", package: "12/12oz Cans" },
      ],
    },
    rubricShelfName: true,
  },
  {
    id: "weird-pack-4-6-12oz",
    name: "Weird pack size 4/6/12oz",
    description: "Distributor pack notation 4/6/12oz (four 6-packs of 12oz) as package_name.",
    csv: `${H}
Riverbend Beverage,Riverbend,,4/6/12oz,24,can,Four 6-packs of 12oz cans,Lager,RB-LAG-46,14.99,400000100032,House lager
`,
    expected: {
      canImport: true,
      skus: ["RB-LAG-46"],
      items: [{ sku: "RB-LAG-46", package: "4/6/12oz", price: "14.99" }],
    },
    checks: ["schema", "sku_fidelity", "prices", "packages"],
    rubricShelfName: true,
  },
  {
    id: "weird-pack-12-16oz-cans",
    name: "Weird pack size 12/16oz CANS",
    description: "Mixed case/spacing pack label common on beer invoices.",
    csv: `${H}
Summit Ale Co,Summit Ale,,12/16oz CANS,12,can,Tallboy 12-pack,West Coast IPA,SA-WC-12TB,19.99,400000100049,Hop-forward IPA
`,
    expected: {
      canImport: true,
      skus: ["SA-WC-12TB"],
      items: [{ sku: "SA-WC-12TB", package: "12/16oz CANS", price: "19.99" }],
    },
    checks: ["schema", "sku_fidelity", "prices", "packages"],
    rubricShelfName: true,
  },
  {
    id: "missing-upc",
    name: "Missing UPC allowed",
    description: "Blank item_upc is fine — optional on Platen CSV; stored as null.",
    csv: `${H}
Cedar Ridge,Cedar Ridge,,6/12oz Bottles,6,btl,,Amber Ale,CR-AMB-6,,400000100056,
Cedar Ridge,Cedar Ridge,,6/12oz Bottles,6,btl,,Porter,CR-POR-6,11.49,,No UPC on file
`,
    expected: {
      // Second row has blank UPC; first row has blank PRICE — that fails.
      // Split: only the blank-UPC row should succeed when price present.
      canImport: false,
      errorFields: ["item_price"],
      minErrors: 1,
    },
    checks: ["schema", "errors"],
  },
  {
    id: "blank-upc-ok",
    name: "Blank UPC with valid price",
    description: "UPC optional; blank becomes null without blocking import.",
    csv: `${H}
Cedar Ridge,Cedar Ridge,,6/12oz Bottles,6,btl,,Porter,CR-POR-6,11.49,,No UPC on file
Cedar Ridge,Cedar Ridge,,6/12oz Bottles,6,btl,,Stout,CR-STT-6,12.99,400000100063,Has UPC
`,
    expected: {
      canImport: true,
      skus: ["CR-POR-6", "CR-STT-6"],
      items: [
        { sku: "CR-POR-6", upc: null, price: "11.49" },
        { sku: "CR-STT-6", upc: "400000100063", price: "12.99" },
      ],
    },
    checks: ["schema", "sku_fidelity", "upc", "prices"],
  },
  {
    id: "malformed-upc-kept",
    name: "Malformed UPC kept as text",
    description: "Non-digit / short UPCs are not invented or dropped — stored as provided.",
    csv: `${H}
North Pier,North Pier,,6/12oz Cans,6,can,,Pilsner,NP-PIL-6,10.49,UPC-BAD,Odd barcode from ERP
North Pier,North Pier,,6/12oz Cans,6,can,,Kolsch,NP-KOL-6,10.99,123,Too short
`,
    expected: {
      canImport: true,
      skus: ["NP-PIL-6", "NP-KOL-6"],
      items: [
        { sku: "NP-PIL-6", upc: "UPC-BAD" },
        { sku: "NP-KOL-6", upc: "123" },
      ],
    },
    checks: ["schema", "sku_fidelity", "upc"],
  },
  {
    id: "broken-quoting-whitespace",
    name: "Quoted commas and padded values",
    description:
      "Quoted item names with commas; padded headers/cells. (Leading spaces before an opening quote are invalid CSV per Papa — not used here.)",
    csv: `  brand_name , package_name , item_name , item_sku , item_price , item_upc
"Fox Hollow","6/12oz Bottles","Pale Ale, Extra Pale",FH-PA-6,$12.50,400000100070
  Fox Hollow  ,  12/12oz Cans  ,  Hazy IPA  ,  FH-HAZY-12  ,  18.00  ,
`,
    expected: {
      canImport: true,
      skus: ["FH-PA-6", "FH-HAZY-12"],
      items: [
        { sku: "FH-PA-6", name: "Pale Ale, Extra Pale", price: "12.50", brand: "Fox Hollow" },
        { sku: "FH-HAZY-12", name: "Hazy IPA", price: "18.00" },
      ],
    },
    checks: ["schema", "sku_fidelity", "prices"],
    rubricShelfName: true,
  },
  {
    id: "duplicate-skus",
    name: "Duplicate SKUs — first wins",
    description: "Same SKU twice (case-insensitive); first row wins, later marked duplicate.",
    csv: `${H}
Twin Lakes,Twin Lakes,,6/12oz,6,btl,,IPA,TL-IPA-6,13.99,400000100087,First
Twin Lakes,Twin Lakes,,12/12oz,12,can,,IPA Updated,TL-IPA-6,15.99,400000100094,Should lose
Twin Lakes,Twin Lakes,,6/12oz,6,btl,,Lager,tl-ipa-6,9.99,400000100100,Case-insensitive dup
`,
    expected: {
      canImport: true,
      skus: ["TL-IPA-6"],
      items: [{ sku: "TL-IPA-6", name: "IPA", price: "13.99" }],
      duplicateSkuRows: [3, 4],
    },
    checks: ["schema", "sku_fidelity", "prices", "duplicates"],
  },
  {
    id: "was-now-extra-columns",
    name: "Was/Now promo columns ignored",
    description:
      "Distributor Was/Now columns must not invent SKUs or break import; item_price wins. Was/Now tag rendering is not in Platen CSV yet.",
    csv: `brand_name,package_name,item_name,item_sku,item_price,was_price,now_price,item_upc
Copper Still,6/12oz Cans,Session IPA,CS-SES-6,8.99,10.99,8.99,400000100117
Copper Still,12/12oz Cans,Session IPA,CS-SES-12,15.99,17.99,15.99,400000100124
`,
    expected: {
      canImport: true,
      skus: ["CS-SES-6", "CS-SES-12"],
      items: [
        { sku: "CS-SES-6", price: "8.99" },
        { sku: "CS-SES-12", price: "15.99" },
      ],
    },
    checks: ["schema", "sku_fidelity", "prices"],
  },
  {
    id: "abbreviated-and-long-names",
    name: "Abbreviated and long product names",
    description: "Short ERP abbreviations vs. very long merchandising titles.",
    csv: `${H}
Blue Sparrow,Blue Sparrow,,6PK,6,can,,BS PA,BS-PA-6,9.49,400000100131,Abbrev
Blue Sparrow,Blue Sparrow,,12/12oz Cans,12,can,,Blue Sparrow Limited Release Barrel-Aged Imperial Stout With Vanilla And Cocoa Nibs Holiday Edition 2026,BS-BAIS-12,24.99,400000100148,Long title
`,
    expected: {
      canImport: true,
      skus: ["BS-PA-6", "BS-BAIS-12"],
      items: [
        { sku: "BS-PA-6", name: "BS PA" },
        {
          sku: "BS-BAIS-12",
          name: "Blue Sparrow Limited Release Barrel-Aged Imperial Stout With Vanilla And Cocoa Nibs Holiday Edition 2026",
        },
      ],
    },
    checks: ["schema", "sku_fidelity"],
    rubricShelfName: true,
  },
  {
    id: "missing-price",
    name: "Missing price blocks import",
    description: "SKU without price is a hard error; whole file refused.",
    csv: `${H}
Oak & Iron,Oak & Iron,,6/12oz,6,btl,,Brown Ale,OI-BRN-6,,400000100155,
`,
    expected: {
      canImport: false,
      errorFields: ["item_price"],
      minErrors: 1,
      skus: [],
    },
    checks: ["schema", "errors", "sku_fidelity"],
  },
  {
    id: "malformed-prices",
    name: "Malformed prices rejected",
    description: "Negative, non-numeric, and partial prices must error — never invent amounts.",
    csv: `${H}
Redline Bev,Redline,,6/12oz,6,can,,Lager,RL-LAG-6,abc,400000100162,
Redline Bev,Redline,,6/12oz,6,can,,Pils,RL-PIL-6,-4.50,400000100179,
Redline Bev,Redline,,6/12oz,6,can,,Ale,RL-ALE-6,8.,400000100186,
`,
    expected: {
      canImport: false,
      errorFields: ["item_price"],
      minErrors: 3,
      skus: [],
    },
    checks: ["schema", "errors", "sku_fidelity"],
  },
  {
    id: "mixed-case-headers",
    name: "Mixed-case and spaced headers",
    description: "Headers normalized: Brand Name / ITEM_SKU / Item Price all map.",
    csv: `Brand Name,Package Name,Item Name,ITEM_SKU,Item Price,Item UPC
Harbor Light,6/12oz Bottles,Marzen,HL-MAR-6,11.25,400000100193
`,
    expected: {
      canImport: true,
      skus: ["HL-MAR-6"],
      items: [{ sku: "HL-MAR-6", brand: "Harbor Light", price: "11.25", upc: "400000100193" }],
    },
    checks: ["schema", "sku_fidelity", "prices", "upc"],
  },
  {
    id: "currency-and-commas",
    name: "Currency symbols and thousands commas",
    description: "parsePrice accepts $ and 1,234.50 forms used in ERP exports.",
    csv: `${H}
Grand Barrel,Grand Barrel,,1/50L Keg,1,keg,,Draft IPA,GB-IPA-KEG,"$189.00",400000100209,Half barrel
Grand Barrel,Grand Barrel,,Case 24/12oz,24,btl,,Draft IPA Bottles,GB-IPA-CS,"1,234.5",400000100216,Pallet line parody price
`,
    expected: {
      canImport: true,
      skus: ["GB-IPA-KEG", "GB-IPA-CS"],
      items: [
        { sku: "GB-IPA-KEG", price: "189.00" },
        { sku: "GB-IPA-CS", price: "1234.50" },
      ],
    },
    checks: ["schema", "sku_fidelity", "prices"],
  },
  {
    id: "package-without-brand",
    name: "Package without brand errors",
    description: "package_name requires brand_name — structural integrity check.",
    csv: `${H}
,,,6/12oz Cans,6,can,,Orphan Pack Item,ORPH-1,9.99,400000100223,
`,
    expected: {
      canImport: false,
      errorFields: ["package_name"],
      minErrors: 1,
    },
    checks: ["schema", "errors"],
  },
];
