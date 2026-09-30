import { registerPdfRenderHandler } from "./pdf-render";

export function registerAllHandlers(): void {
  registerPdfRenderHandler();
}

export { registerPdfRenderHandler, handlePdfRender } from "./pdf-render";
export type { PdfRenderResult } from "./pdf-render";
