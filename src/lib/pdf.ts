import { chromium, type Browser } from "playwright";

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
    });
  }
  return browser;
}

interface TagItem {
  name: string;
  sku: string;
  price: string;
  description?: string | null;
}

function generateTagsHTML(items: TagItem[], projectName: string): string {
  const tags = items
    .map(
      (item) => `
    <div class="tag">
      <div class="tag-header">
        <span class="sku">${escapeHtml(item.sku)}</span>
      </div>
      <div class="tag-name">${escapeHtml(item.name)}</div>
      ${item.description ? `<div class="tag-description">${escapeHtml(item.description)}</div>` : ""}
      <div class="tag-price">$${parseFloat(item.price).toFixed(2)}</div>
    </div>
  `
    )
    .join("");

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(projectName)} - Shelf Tags</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    @page {
      size: letter;
      margin: 0.5in;
    }
    
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      font-size: 12pt;
      line-height: 1.4;
      color: #000;
      background: #fff;
    }
    
    .header {
      text-align: center;
      margin-bottom: 0.5in;
      padding-bottom: 0.25in;
      border-bottom: 2px solid #333;
    }
    
    .header h1 {
      font-size: 18pt;
      font-weight: bold;
      color: #333;
    }
    
    .header p {
      font-size: 10pt;
      color: #666;
      margin-top: 4pt;
    }
    
    .tags-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 0.25in;
    }
    
    .tag {
      border: 2px solid #333;
      border-radius: 8px;
      padding: 0.2in;
      break-inside: avoid;
      page-break-inside: avoid;
      background: #fff;
      min-height: 1.5in;
      display: flex;
      flex-direction: column;
    }
    
    .tag-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 0.1in;
    }
    
    .sku {
      font-size: 8pt;
      color: #666;
      font-family: monospace;
    }
    
    .tag-name {
      font-size: 14pt;
      font-weight: bold;
      color: #000;
      margin-bottom: 0.05in;
      flex-grow: 1;
    }
    
    .tag-description {
      font-size: 9pt;
      color: #444;
      margin-bottom: 0.1in;
      line-height: 1.3;
    }
    
    .tag-price {
      font-size: 24pt;
      font-weight: bold;
      color: #c00;
      text-align: right;
      margin-top: auto;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>${escapeHtml(projectName)}</h1>
    <p>Generated on ${new Date().toLocaleDateString()}</p>
  </div>
  <div class="tags-grid">
    ${tags}
  </div>
</body>
</html>
`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export async function generatePDF(
  items: TagItem[],
  projectName: string
): Promise<Buffer> {
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    const html = generateTagsHTML(items, projectName);
    await page.setContent(html, { waitUntil: "networkidle" });

    const pdfBuffer = await page.pdf({
      format: "Letter",
      printBackground: true,
      margin: {
        top: "0.5in",
        right: "0.5in",
        bottom: "0.5in",
        left: "0.5in",
      },
    });

    return Buffer.from(pdfBuffer);
  } finally {
    await page.close();
  }
}
