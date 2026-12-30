import jsPDF from "jspdf";
import html2canvas from "html2canvas";

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent);

function savePdfBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);

  // iOS Safari often ignores download attribute; opening in new tab is the most reliable fallback.
  if (isIOS()) {
    window.open(url, "_blank");
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }

  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

function addCanvasAsMultiPagePdf(
  doc: jsPDF,
  canvas: HTMLCanvasElement,
  addPageBefore = false,
  marginMm = 15,
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - marginMm * 2;
  const contentHeight = pageHeight - marginMm * 2;

  const imgWidth = contentWidth;
  const imgHeight = (canvas.height * imgWidth) / canvas.width;
  const pageHeightPx = (canvas.width * contentHeight) / contentWidth;
  const totalPages = Math.ceil(canvas.height / pageHeightPx);

  for (let pageIndex = 0; pageIndex < totalPages; pageIndex += 1) {
    if (addPageBefore || pageIndex > 0) {
      doc.addPage();
    }

    const pageCanvas = document.createElement("canvas");
    const context = pageCanvas.getContext("2d");
    if (!context) continue;

    const sourceY = pageIndex * pageHeightPx;
    const remainingHeight = canvas.height - sourceY;
    const sliceHeight = Math.min(pageHeightPx, remainingHeight);

    pageCanvas.width = canvas.width;
    pageCanvas.height = sliceHeight;

    context.drawImage(
      canvas,
      0,
      sourceY,
      canvas.width,
      sliceHeight,
      0,
      0,
      canvas.width,
      sliceHeight,
    );

    const pageData = pageCanvas.toDataURL("image/jpeg", 0.92);
    const pageRenderHeight = (sliceHeight * imgWidth) / canvas.width;
    doc.addImage(pageData, "JPEG", marginMm, marginMm, imgWidth, pageRenderHeight);
  }
}

export async function downloadPdfFromElement(element: HTMLElement, filename: string) {
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    backgroundColor: "#ffffff",
    logging: false,
  });

  const doc = new jsPDF("p", "mm", "a4");
  addCanvasAsMultiPagePdf(doc, canvas);
  const blob = doc.output("blob");
  savePdfBlob(blob, filename);
}

export async function downloadPdfFromElements(
  elements: HTMLElement[],
  filename: string,
  options?: { scale?: number; onProgress?: (done: number, total: number) => void },
) {
  const validElements = elements.filter(Boolean);
  if (validElements.length === 0) return;

  // Lower raster scale for bulk jobs keeps output readable but much faster.
  const scale = options?.scale ?? (validElements.length > 3 ? 1.4 : 2);

  const doc = new jsPDF("p", "mm", "a4");
  let isFirstElement = true;
  let done = 0;

  for (const element of validElements) {
    const canvas = await html2canvas(element, {
      scale,
      useCORS: true,
      backgroundColor: "#ffffff",
      logging: false,
      imageTimeout: 0,
    });

    addCanvasAsMultiPagePdf(doc, canvas, !isFirstElement);
    isFirstElement = false;
    done += 1;
    options?.onProgress?.(done, validElements.length);
    // Yield to the browser so the UI (and progress toast) stays responsive.
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  const blob = doc.output("blob");
  savePdfBlob(blob, filename);
}

