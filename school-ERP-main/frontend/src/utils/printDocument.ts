import { translate } from "@/i18n/translations";
type PrintOrientation = "auto" | "portrait" | "landscape";
const utilityT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

interface PrintOptions {
  orientation?: PrintOrientation;
  marginMm?: number;
}

function getInlinedCssText(): string {
  const cssTexts: string[] = [];

  // Collect all CSS from stylesheets (both <style> and <link>)
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      const rules = sheet.cssRules || sheet.rules;
      if (rules) {
        for (const rule of Array.from(rules)) {
          cssTexts.push(rule.cssText);
        }
      }
    } catch {
      // Cross-origin sheets can't be read; copy the link tag as fallback
      if (sheet.ownerNode) {
        cssTexts.push(`/* external: ${(sheet.ownerNode as HTMLLinkElement).href || "unknown"} */`);
      }
    }
  }

  return cssTexts.join("\n");
}

function getTableColumnCount(element: HTMLElement): number {
  let maxColumns = 0;
  const tables = Array.from(element.querySelectorAll("table"));

  for (const table of tables) {
    const rows = Array.from(table.querySelectorAll("tr"));
    for (const row of rows) {
      const columns = row.querySelectorAll("th, td").length;
      if (columns > maxColumns) {
        maxColumns = columns;
      }
    }
  }

  return maxColumns;
}

function resolveOrientation(elements: HTMLElement[], orientation: PrintOrientation): "portrait" | "landscape" {
  if (orientation !== "auto") {
    return orientation;
  }

  const maxColumns = elements.reduce((max, el) => Math.max(max, getTableColumnCount(el)), 0);
  return maxColumns >= 10 ? "landscape" : "portrait";
}

export async function printElements(elements: HTMLElement[], title = "Report", options: PrintOptions = {}) {
  const printable = elements.filter(Boolean);
  if (printable.length === 0) return;
  const orientation = resolveOrientation(printable, options.orientation || "auto");
  const marginMm = options.marginMm ?? 15;
  const pageSize = orientation === "landscape" ? "A4 landscape" : "A4 portrait";

  const inlinedCss = getInlinedCssText();
  const bodyHtml = printable
    .map(
      (el, index) => `
        <section class="print-section ${index < printable.length - 1 ? "page-break" : ""}">
          ${el.outerHTML}
        </section>
      `,
    )
    .join("\n");

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.right = "0";
  iframe.style.bottom = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  iframe.style.visibility = "hidden";
  document.body.appendChild(iframe);

  const frameWindow = iframe.contentWindow;
  const frameDocument = frameWindow?.document;
  if (!frameWindow || !frameDocument) {
    iframe.remove();
    throw new Error(utilityT("Could not initialize print preview."));
  }

  frameDocument.open();
  frameDocument.write(`
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <base href="${window.location.origin}/" />
        <title>${title}</title>
        <style>${inlinedCss}</style>
        <style>
          @page { size: ${pageSize}; margin: ${marginMm}mm 12mm; }
          html, body { margin: 0; padding: 0; background: #fff !important; color: #000 !important; }
          body {
            -webkit-print-color-adjust: exact;
            print-color-adjust: exact;
          }
          .print-section {
            width: 100%;
            background: #fff !important;
            color: #000 !important;
          }
          .page-break {
            break-after: page;
            page-break-after: always;
          }
        </style>
      </head>
      <body>
        ${bodyHtml}
      </body>
    </html>
  `);
  frameDocument.close();

  await new Promise<void>((resolve) => {
    let resolved = false;
    const finish = () => {
      if (resolved) return;
      resolved = true;
      setTimeout(() => iframe.remove(), 250);
      resolve();
    };

    const onAfterPrint = () => finish();
    frameWindow.addEventListener("afterprint", onAfterPrint, { once: true });

    const onReady = () => {
      frameWindow.focus();
      frameWindow.print();
      setTimeout(finish, 1500);
    };

    if (frameDocument.readyState === "complete") {
      setTimeout(onReady, 300);
      return;
    }

    iframe.addEventListener("load", () => setTimeout(onReady, 300), { once: true });
    setTimeout(finish, 5000);
  });
}
