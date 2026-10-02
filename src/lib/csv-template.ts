/**
 * The catalog CSV template offered by "Download template" on the import page.
 * Every column here is one the Platen-format importer accepts
 * (src/app/api/import/route.ts). item_upc is optional: rows may leave it blank.
 * Sample UPCs use the 4-prefix (in-store / local use) range so they never
 * match a real product.
 */
export const CSV_TEMPLATE_FILENAME = "catalog-import-template.csv";

export const CSV_TEMPLATE = `manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description
Nature's Best Foods Inc.,Nature's Best,Fresh produce and natural foods,Bunch,1,bunch,Fresh produce bunch,Organic Bananas,PROD-001,1.49,400000000015,Fresh organic bananas sold by the bunch
Nature's Best Foods Inc.,Nature's Best,,5oz Container,5,oz,Small container,Baby Spinach,PROD-002,4.49,400000000022,Organic baby spinach leaves
Organic Valley Cooperative,Organic Valley,Premium organic dairy,Gallon,1,gal,1 gallon container,Organic Whole Milk,PROD-003,4.99,400000000039,Fresh organic whole milk
Organic Valley Cooperative,Organic Valley,,Half Gallon,0.5,gal,Half gallon container,Organic 2% Milk,PROD-004,3.49,,Fresh organic 2% milk
Organic Valley Cooperative,Organic Valley,,Dozen Eggs,12,ct,Carton of 12 eggs,Free Range Eggs,PROD-005,6.49,400000000053,Dozen large free range eggs
,Artisan Bakery,Hand-crafted baked goods,Single Loaf,1,loaf,Single artisan loaf,Sourdough Bread,PROD-006,5.99,,Fresh baked artisan sourdough loaf`;
