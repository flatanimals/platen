# Platen Preview & Template Registry Demo

This document explains how to demo the in-browser tag preview and template registry features.

## Quick Start

1. Start the dev server:
   ```bash
   npm run dev
   ```

2. Open [http://localhost:3847](http://localhost:3847)

3. Sign in with demo credentials:
   - Email: `demo@example.com`
   - Password: `demo123`

## Demo Walkthrough

### 1. Navigate to a Project

1. Go to **Projects** in the navigation
2. Click on "Weekly Sale Tags" (the seeded demo project)
3. You should see items in the project

### 2. Open the Preview

1. Click the **Preview** button (blue, next to Edit)
2. You'll see the Tag Preview page with:
   - Template selector dropdown
   - View mode toggle (Sheet/Single)
   - Sheet preview with grid overlay

### 3. Try Different Templates

Use the template selector to switch between:

| Template | Width | Tags/Sheet | Use Case |
|----------|-------|------------|----------|
| shelf-200 | 2.0" | 20 | Compact items |
| shelf-250 | 2.5" | 15 | Small-medium items |
| **shelf-300** | 3.0" | 15 | **Default** (TagCaddy) |
| shelf-325 | 3.25" | 15 | Longer names |
| shelf-500 | 5.0" | 10 | Large displays |

Notice how:
- Tag sizes change
- Grid layout adapts
- Tags/sheet count updates

### 4. Toggle View Modes

- **Sheet View**: Shows full letter-landscape page with grid
- **Single Tags**: Shows individual tags for detailed inspection

### 5. Generate PDF

1. From the preview page, click **Generate PDF**
2. Or use the direct link with template parameter:
   ```
   /api/projects/{id}/pdf?template=shelf-300
   ```
3. The PDF uses the same HTML/CSS as the preview

### 6. Multi-Page Projects

If a project has more items than fit on one sheet:
- Use pagination controls to navigate pages
- PDF will automatically generate multiple pages

## API Endpoints

### GET `/api/projects/{id}/pdf`

Generate PDF for a project.

**Query Parameters:**
- `template` (optional): Template ID. Default: `shelf-300`

**Valid template IDs:**
- `shelf-200`
- `shelf-250`
- `shelf-300` (default)
- `shelf-325`
- `shelf-500`

**Example:**
```bash
curl -o tags.pdf "http://localhost:3847/api/projects/{id}/pdf?template=shelf-500"
```

## Template Registry

Templates are defined in `src/lib/templates/registry.ts`. Each template includes:

- **id**: Unique identifier (e.g., `shelf-300`)
- **version**: Semver version string
- **name**: Display name
- **description**: Human-readable description
- **size**: Physical dimensions (inches and points)
- **sheet**: Paper configuration (letter landscape)
- **grid**: Column/row layout
- **tagsPerSheet**: Calculated capacity

## File Structure

```
src/lib/templates/
├── index.ts          # Re-exports
├── registry.ts       # Template definitions
└── html.ts           # HTML/CSS generation

src/components/preview/
├── index.ts          # Re-exports
├── TemplateSelector.tsx
├── TagPreview.tsx
└── SheetPreview.tsx

src/app/dashboard/projects/[id]/preview/
├── page.tsx          # Server component
└── ProjectPreviewClient.tsx  # Client component
```

## Technical Notes

### Preview-Print Fidelity

The preview uses the same `generateTagCellHTML()` and `generateSheetHTML()` functions as PDF generation. This ensures WYSIWYG behavior.

### Units

- Internal calculations use PDF points (72pt = 1 inch)
- Preview converts to CSS pixels (96px/inch) for browser rendering
- PDF generation uses native point dimensions

### Scaling

The sheet preview scales to fit the viewport while maintaining aspect ratio. Default scale is 0.75x for the interactive grid view.

## Troubleshooting

**Preview not loading:**
- Check browser console for errors
- Ensure JavaScript is enabled

**PDF generation fails:**
- Verify Playwright browsers are installed: `npx playwright install chromium`
- Check server logs for errors

**Template not found:**
- Use one of the valid template IDs listed above
- Check spelling (case-sensitive)
