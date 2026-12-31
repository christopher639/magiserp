import { useState } from "react";
import { format } from "date-fns";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useLanguage } from "@/contexts/LanguageContext";

export interface StatementRow {
  date: string;
  ref: string;
  description: string;
  debit: number;
  credit: number;
  balance: number;
}

export interface StatementGroup {
  label: string;
  rows: StatementRow[];
}

interface LearnerFeeStatementProps {
  groups: StatementGroup[];
  totalDebit: number;
  totalCredit: number;
  totalBalance: number;
  learnerName: string;
  admissionNumber: string;
  gradeName?: string;
  streamName?: string;
  boardingLabel?: string;
  admissionYear?: string;
  /** Unique DOM id so several statements can exist on one page */
  elementId?: string;
}

const money = (n: number) =>
  `KES ${Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function LearnerFeeStatement({
  groups,
  totalDebit,
  totalCredit,
  totalBalance,
  learnerName,
  admissionNumber,
  gradeName,
  streamName,
  boardingLabel,
  admissionYear,
  elementId = "learner-fee-statement",
}: LearnerFeeStatementProps) {
  const { t } = useLanguage();
  const { schoolInfo } = useSchoolInfo();
  const [downloading, setDownloading] = useState(false);

  const loadLogo = (url?: string | null) =>
    new Promise<HTMLImageElement | null>((resolve) => {
      if (!url) return resolve(null);
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = url;
    });

  const handleDownload = async () => {
    const el = document.getElementById(elementId);
    if (!el) return;
    setDownloading(true);

    // Render an off-screen copy at a fixed desktop width so the PDF is never
    // clipped by the on-screen horizontal scrolling on small devices.
    const holder = document.createElement("div");
    holder.style.cssText =
      "position:fixed;left:-10000px;top:0;width:1000px;background:transparent;z-index:-1;";
    const clone = el.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.style.width = "1000px";
    clone.style.background = "transparent";
    clone.querySelectorAll<HTMLElement>("*").forEach((node) => {
      node.style.overflow = "visible";
      node.style.maxWidth = "none";
    });
    holder.appendChild(clone);
    document.body.appendChild(holder);

    try {
      const [canvas, logo] = await Promise.all([
        html2canvas(clone, {
          scale: 2,
          backgroundColor: null,
          useCORS: true,
          windowWidth: 1000,
        }),
        loadLogo(schoolInfo?.logo_url),
      ]);

      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const imgWidth = pageWidth - margin * 2;
      const usableHeight = pageHeight - margin * 2;
      // How many source pixels fit on one PDF page
      const pxPerPage = Math.floor((usableHeight * canvas.width) / imgWidth);
      const totalPages = Math.max(1, Math.ceil(canvas.height / pxPerPage));

      const drawWatermark = () => {
        if (!logo) return;
        const size = Math.min(pageWidth, pageHeight) * 0.55;
        const ratio = logo.naturalHeight / logo.naturalWidth || 1;
        const w = size;
        const h = size * ratio;
        const gs = (pdf as any).GState ? new (pdf as any).GState({ opacity: 0.08 }) : null;
        if (gs) (pdf as any).setGState(gs);
        pdf.addImage(logo, "PNG", (pageWidth - w) / 2, (pageHeight - h) / 2, w, h, undefined, "FAST");
        if (gs) (pdf as any).setGState(new (pdf as any).GState({ opacity: 1 }));
      };

      for (let page = 0; page < totalPages; page++) {
        if (page > 0) pdf.addPage();
        drawWatermark();

        const sliceHeight = Math.min(pxPerPage, canvas.height - page * pxPerPage);
        const slice = document.createElement("canvas");
        slice.width = canvas.width;
        slice.height = sliceHeight;
        const ctx = slice.getContext("2d");
        if (!ctx) continue;
        ctx.drawImage(
          canvas,
          0,
          page * pxPerPage,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight,
        );
        // Transparent PNG so the watermark shows through the white gaps
        const imgData = slice.toDataURL("image/png");
        const sliceMm = (sliceHeight * imgWidth) / canvas.width;
        pdf.addImage(imgData, "PNG", margin, margin, imgWidth, sliceMm, undefined, "FAST");
      }

      const safeName = `${learnerName || "Learner"}-${admissionNumber || ""}`
        .replace(/[^a-z0-9\-_ ]/gi, "")
        .trim()
        .replace(/\s+/g, "-");
      pdf.save(`Fee-Statement-${safeName}.pdf`);
    } finally {
      document.body.removeChild(holder);
      setDownloading(false);
    }
  };

  return (
    <Card className="overflow-hidden w-full max-w-full">
      <CardContent className="p-0">
        <div id={elementId} className="bg-background p-2 sm:p-3 md:p-5">
          {/* School header */}
          <div className="flex items-center gap-2 border-b border-border pb-3 mb-4">
            {schoolInfo?.logo_url && (
              <img
                src={schoolInfo.logo_url}
                alt={`${schoolInfo?.school_name || "School"} logo`}
                className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
              />
            )}
            <div className="min-w-0 text-left">
              <h2 className="text-base sm:text-lg md:text-xl font-bold uppercase tracking-wide truncate">
                {schoolInfo?.school_name || "School Name"}
              </h2>
              {schoolInfo?.address && <p className="text-[11px] sm:text-xs text-muted-foreground truncate">{schoolInfo.address}</p>}
              {(schoolInfo?.phone || schoolInfo?.email) && (
                <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                  {[schoolInfo?.phone && `TEL: ${schoolInfo.phone}`, schoolInfo?.email && `Email: ${schoolInfo.email}`]
                    .filter(Boolean)
                    .join("  |  ")}
                </p>
              )}
              <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide mt-1">{t("Fee Statement")}</h3>
            </div>
            <Button
              onClick={handleDownload}
              disabled={downloading}
              size="sm"
              className="ml-auto shrink-0 gap-1.5 rounded-sm px-2 text-xs sm:px-3 sm:text-sm"
            >
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {downloading ? "Preparing..." : "Download"}
            </Button>
          </div>

          {/* Learner details */}
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] sm:text-xs md:text-sm border border-border p-2 sm:p-3 mb-4 sm:mb-6">
            <div className="min-w-0 flex gap-1 sm:gap-2">
              <span className="font-semibold uppercase shrink-0">{t("Name:")}</span>
              <span className="text-muted-foreground truncate">{learnerName}</span>
            </div>
            <div className="min-w-0 flex gap-1 sm:gap-2">
              <span className="font-semibold uppercase shrink-0">{t("Adm:")}</span>
              <span className="text-muted-foreground truncate">{admissionNumber}</span>
            </div>
            <div className="min-w-0 flex gap-1 sm:gap-2">
              <span className="font-semibold uppercase shrink-0">{t("Grade:")}</span>
              <span className="text-muted-foreground truncate">
                {gradeName || "-"}{streamName ? ` · ${streamName}` : ""}
              </span>
            </div>
            <div className="min-w-0 flex gap-1 sm:gap-2">
              <span className="font-semibold uppercase shrink-0">{t("Category:")}</span>
              <span className="text-muted-foreground truncate">{boardingLabel || "-"}</span>
            </div>
            {admissionYear && (
              <div className="flex gap-2">
                <span className="font-semibold uppercase">{t("Admission Year:")}</span>
                <span className="text-muted-foreground">{admissionYear}</span>
              </div>
            )}
          </div>

          {/* Period tables */}
          {groups.length === 0 ? (
            <p className="text-center text-sm text-muted-foreground py-8">{t("No statement entries yet")}</p>
          ) : (
            groups.map((group) => (
              <div key={group.label} className="mb-6">
                <p className="text-xs md:text-sm font-bold uppercase tracking-wide mb-2">{group.label}</p>
                <div className="w-full max-w-full overflow-x-auto overscroll-x-contain print:overflow-visible">
                  <table className="w-full min-w-[680px] print:min-w-0 border-collapse text-xs md:text-sm">
                    <thead>
                      <tr className="bg-muted/60">
                        <th className="border border-border px-2 py-1.5 text-left w-10">{t("No")}</th>
                        <th className="border border-border px-2 py-1.5 text-left w-28">{t("Date")}</th>
                        <th className="border border-border px-2 py-1.5 text-left w-32">{t("Ref")}</th>
                        <th className="border border-border px-2 py-1.5 text-left">{t("Description")}</th>
                        <th className="border border-border px-2 py-1.5 text-right w-32">{t("Debit (KES)")}</th>
                        <th className="border border-border px-2 py-1.5 text-right w-32">{t("Credit (KES)")}</th>
                        <th className="border border-border px-2 py-1.5 text-right w-32">{t("Balance (KES)")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((row, idx) => (
                        <tr key={`${group.label}-${idx}`}>
                          <td className="border border-border px-2 py-1.5">{idx + 1}</td>
                          <td className="border border-border px-2 py-1.5 whitespace-nowrap">
                            {row.date ? format(new Date(row.date), "dd/MM/yyyy") : "-"}
                          </td>
                          <td className="border border-border px-2 py-1.5 font-mono">{row.ref || "-"}</td>
                          <td className="border border-border px-2 py-1.5">{row.description}</td>
                          <td className="border border-border px-2 py-1.5 text-right whitespace-nowrap">
                            {money(row.debit)}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-right whitespace-nowrap">
                            {money(row.credit)}
                          </td>
                          <td className="border border-border px-2 py-1.5 text-right whitespace-nowrap font-medium">
                            {money(row.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))
          )}

          {/* Totals */}
          <div className="mt-6">
            <p className="text-xs md:text-sm font-bold uppercase tracking-wide mb-2">{t("Total")}</p>
            <div className="w-full max-w-full overflow-x-auto overscroll-x-contain print:overflow-visible">
              <table className="w-full min-w-[420px] print:min-w-0 border-collapse text-xs md:text-sm">
                <thead>
                  <tr className="bg-muted/60">
                    <th className="border border-border px-2 py-1.5 text-right">{t("Debit (KES)")}</th>
                    <th className="border border-border px-2 py-1.5 text-right">{t("Credit (KES)")}</th>
                    <th className="border border-border px-2 py-1.5 text-right">{t("Balance (KES)")}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="font-bold">
                    <td className="border border-border px-2 py-1.5 text-right">
                      {totalDebit.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-border px-2 py-1.5 text-right">
                      {totalCredit.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="border border-border px-2 py-1.5 text-right">
                      {totalBalance.toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>

      </CardContent>
    </Card>
  );
}
