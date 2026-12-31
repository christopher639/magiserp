import { useMemo, useState } from "react";
import { format } from "date-fns";
import html2canvas from "html2canvas";
import { jsPDF } from "jspdf";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Loader2, FileSpreadsheet } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useGrades } from "@/hooks/useGrades";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { useLanguage } from "@/contexts/LanguageContext";

interface StatementLine {
  id: string;
  entry_date: string;
  entry_type: string;
  description: string;
  reference: string | null;
  learner_id: string;
  learner_name: string;
  admission_number: string;
  academic_year: string | null;
  term: string | null;
  grade_name: string | null;
  debit: number;
  credit: number;
  running_balance: number;
}

interface Summary {
  opening_balance: number;
  total_charged: number;
  total_paid: number;
  total_discounts: number;
  total_written_off: number;
  period_movement: number;
  closing_balance: number;
  learner_count: number;
  entry_count: number;
}

interface BreakdownRow {
  academic_year: string | null;
  term: string | null;
  grade_name: string | null;
  total_charged: number;
  total_paid: number;
  total_discounts: number;
  balance: number;
}

const ELEMENT_ID = "school-fee-statement";

const num = (v: any) => Number(v || 0);
const money = (n: number) =>
  Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const termLabel = (t?: string | null) =>
  t ? t.replace("term_", "Term ") : "General";

export function SchoolFinanceStatement() {
  const { t } = useLanguage();
  const { schoolInfo } = useSchoolInfo();
  const { grades } = useGrades();
  const { academicYears, currentYear } = useAcademicYears();

  const [year, setYear] = useState<string>("all");
  const [term, setTerm] = useState<string>("all");
  const [gradeId, setGradeId] = useState<string>("all");
  const [startDate, setStartDate] = useState<string>("");
  const [endDate, setEndDate] = useState<string>("");
  const [scope, setScope] = useState<string>("active");
  const [showFilters, setShowFilters] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const filters = {
    p_academic_year: year === "all" ? null : year,
    p_term: term === "all" ? null : term,
    p_grade_id: gradeId === "all" ? null : gradeId,
    p_start: startDate || null,
    p_end: endDate || null,
    p_active_only: scope === "active",
  };

  const filterKey = JSON.stringify(filters);

  const { data, isLoading } = useQuery({
    queryKey: ["schoolFeeStatement", filterKey],
    staleTime: 60 * 1000,
    queryFn: async () => {
      const client = azureApi as any;
      const [linesRes, summaryRes, breakdownRes] = await Promise.all([
        client.rpc("get_school_fee_statement", { ...filters, p_limit: 2000 }),
        client.rpc("get_school_fee_summary", filters),
        client.rpc("get_school_fee_period_breakdown", {
          p_academic_year: filters.p_academic_year,
          p_term: filters.p_term,
          p_grade_id: filters.p_grade_id,
          p_active_only: filters.p_active_only,
        }),
      ]);
      if (linesRes.error) throw linesRes.error;
      if (summaryRes.error) throw summaryRes.error;
      if (breakdownRes.error) throw breakdownRes.error;

      const s = Array.isArray(summaryRes.data) ? summaryRes.data[0] : summaryRes.data;
      const summary: Summary = {
        opening_balance: num(s?.opening_balance),
        total_charged: num(s?.total_charged),
        total_paid: num(s?.total_paid),
        total_discounts: num(s?.total_discounts),
        total_written_off: num(s?.total_written_off),
        period_movement: num(s?.period_movement),
        closing_balance: num(s?.closing_balance),
        learner_count: Number(s?.learner_count || 0),
        entry_count: Number(s?.entry_count || 0),
      };

      const lines: StatementLine[] = (linesRes.data || []).map((r: any) => ({
        ...r,
        debit: num(r.debit),
        credit: num(r.credit),
        running_balance: num(r.running_balance),
      }));

      const breakdown: BreakdownRow[] = (breakdownRes.data || []).map((r: any) => ({
        academic_year: r.academic_year,
        term: r.term,
        grade_name: r.grade_name,
        total_charged: num(r.total_charged),
        total_paid: num(r.total_paid),
        total_discounts: num(r.total_discounts),
        balance: num(r.balance),
      }));

      return { lines, summary, breakdown };
    },
  });

  const lines = data?.lines || [];
  const summary = data?.summary;
  const breakdown = data?.breakdown || [];

  const totals = useMemo(() => {
    const debit = lines.reduce((sum, l) => sum + l.debit, 0);
    const credit = lines.reduce((sum, l) => sum + l.credit, 0);
    return { debit, credit, balance: (summary?.opening_balance || 0) + debit - credit };
  }, [lines, summary]);

  const periodLabel = useMemo(() => {
    const parts: string[] = [];
    parts.push(year === "all" ? "All academic years" : year);
    if (term !== "all") parts.push(termLabel(term));
    if (gradeId !== "all") parts.push(grades.find((g: any) => g.id === gradeId)?.name || "");
    if (startDate || endDate) {
      parts.push(`${startDate || "start"} to ${endDate || "today"}`);
    }
    return parts.filter(Boolean).join("  ·  ");
  }, [year, term, gradeId, startDate, endDate, grades]);

  const handleCsv = () => {
    const header = [
      "No", "Date", "Ref", "Admission No", "Learner", "Grade", "Year", "Term",
      "Description", "Debit (KES)", "Credit (KES)", "Balance (KES)",
    ];
    const rows = lines.map((l, i) => [
      i + 1,
      l.entry_date,
      l.reference || "",
      l.admission_number,
      l.learner_name,
      l.grade_name || "",
      l.academic_year || "",
      termLabel(l.term),
      `"${(l.description || "").replace(/"/g, "'")}"`,
      l.debit.toFixed(2),
      l.credit.toFixed(2),
      l.running_balance.toFixed(2),
    ]);
    const csv = [
      [`${schoolInfo?.school_name || "School"} - Financial Statement`],
      [periodLabel],
      [],
      header,
      ...rows,
      [],
      ["Opening Balance", (summary?.opening_balance || 0).toFixed(2)],
      ["Total Debit", totals.debit.toFixed(2)],
      ["Total Credit", totals.credit.toFixed(2)],
      ["Closing Balance", totals.balance.toFixed(2)],
    ]
      .map((r) => (Array.isArray(r) ? r.join(",") : r))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `school-financial-statement-${Date.now()}.csv`;
    link.click();
  };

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
    const el = document.getElementById(ELEMENT_ID);
    if (!el) return;
    setDownloading(true);

    const holder = document.createElement("div");
    holder.style.cssText =
      "position:fixed;left:-10000px;top:0;width:1100px;background:transparent;z-index:-1;";
    const clone = el.cloneNode(true) as HTMLElement;
    clone.removeAttribute("id");
    clone.style.width = "1100px";
    clone.querySelectorAll<HTMLElement>("*").forEach((node) => {
      node.style.overflow = "visible";
      node.style.maxWidth = "none";
    });
    holder.appendChild(clone);
    document.body.appendChild(holder);

    try {
      const [canvas, logo] = await Promise.all([
        html2canvas(clone, { scale: 2, backgroundColor: null, useCORS: true, windowWidth: 1100 }),
        loadLogo(schoolInfo?.logo_url),
      ]);

      const pdf = new jsPDF("p", "mm", "a4");
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const imgWidth = pageWidth - margin * 2;
      const usableHeight = pageHeight - margin * 2;
      const pxPerPage = Math.floor((usableHeight * canvas.width) / imgWidth);
      const totalPages = Math.max(1, Math.ceil(canvas.height / pxPerPage));

      const drawWatermark = () => {
        if (!logo) return;
        const size = Math.min(pageWidth, pageHeight) * 0.55;
        const ratio = logo.naturalHeight / logo.naturalWidth || 1;
        const gs = (pdf as any).GState ? new (pdf as any).GState({ opacity: 0.08 }) : null;
        if (gs) (pdf as any).setGState(gs);
        pdf.addImage(logo, "PNG", (pageWidth - size) / 2, (pageHeight - size * ratio) / 2, size, size * ratio, undefined, "FAST");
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
        ctx.drawImage(canvas, 0, page * pxPerPage, canvas.width, sliceHeight, 0, 0, canvas.width, sliceHeight);
        const sliceMm = (sliceHeight * imgWidth) / canvas.width;
        pdf.addImage(slice.toDataURL("image/png"), "PNG", margin, margin, imgWidth, sliceMm, undefined, "FAST");
      }

      pdf.save(`School-Financial-Statement-${format(new Date(), "yyyy-MM-dd")}.pdf`);
    } finally {
      document.body.removeChild(holder);
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end gap-2 flex-wrap">
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button onClick={handleDownload} disabled={downloading} size="sm" className="gap-2">
            {downloading && <Loader2 className="h-4 w-4 animate-spin" />}
            {downloading ? "Preparing..." : "Download"}
          </Button>
          <Button onClick={handleCsv} variant="outline" size="sm" className="gap-2">
            <FileSpreadsheet className="h-4 w-4" />

            {t("CSV")}
          </Button>
          <Button variant="outline" size="sm" onClick={() => setShowFilters((prev) => !prev)}>

            {t("Filters")}
          </Button>
        </div>
      </div>

      {showFilters && (
        <Card>
          <CardContent className="p-3 grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="space-y-1">
              <Label className="text-xs">{t("Academic Year")}</Label>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All Years")}</SelectItem>
                  {academicYears.map((y: any) => (
                    <SelectItem key={y.id} value={String(y.year)}>{y.year}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("Term")}</Label>
              <Select value={term} onValueChange={setTerm}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All Terms")}</SelectItem>
                  <SelectItem value="term_1">{t("Term 1")}</SelectItem>
                  <SelectItem value="term_2">{t("Term 2")}</SelectItem>
                  <SelectItem value="term_3">{t("Term 3")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("Grade")}</Label>
              <Select value={gradeId} onValueChange={setGradeId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">{t("All Grades")}</SelectItem>
                  {grades.map((g: any) => (
                    <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("From")}</Label>
              <Input type="date" className="h-8 text-xs" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("To")}</Label>
              <Input type="date" className="h-8 text-xs" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{t("Learners")}</Label>
              <Select value={scope} onValueChange={setScope}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">{t("Active only")}</SelectItem>
                  <SelectItem value="all">{t("All learners")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : (
        <Card className="overflow-hidden w-full max-w-full">
          <CardContent className="p-0">
            <div id={ELEMENT_ID} className="bg-background p-1.5 sm:p-2 md:p-3">
              {/* School header */}
              <div className="flex items-center gap-3 border-b border-border pb-3 mb-4">
                {schoolInfo?.logo_url && (
                  <img
                    src={schoolInfo.logo_url}
                    alt={`${schoolInfo?.school_name || "School"} logo`}
                    className="h-14 w-14 shrink-0 object-contain sm:h-16 sm:w-16"
                  />
                )}
                <div className="min-w-0 text-left">
                  <h2 className="text-base font-bold uppercase tracking-wide md:text-lg">
                    {schoolInfo?.school_name || "School Name"}
                  </h2>
                  {schoolInfo?.email && <p className="truncate text-xs text-muted-foreground">{schoolInfo.email}</p>}
                  {(schoolInfo?.address || schoolInfo?.phone) && (
                    <p className="truncate text-xs text-muted-foreground">
                      {[schoolInfo?.address, schoolInfo?.phone && `TEL: ${schoolInfo.phone}`].filter(Boolean).join("  |  ")}
                    </p>
                  )}
                </div>
              </div>

              <h3 className="text-center text-base font-bold uppercase tracking-wide mb-1">

                {t("School Financial Statement")}
              </h3>
              <p className="text-center text-xs text-muted-foreground mb-4">
                {periodLabel}  {t("· Generated")} {format(new Date(), "dd/MM/yyyy HH:mm")}
              </p>

              {/* General summary only */}
              <div className="mt-4 rounded-md border border-border bg-muted/20 p-3">
                <p className="text-xs md:text-sm font-bold uppercase tracking-wide mb-3">{t("General Summary")}</p>
                <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-x-6 gap-y-2 text-xs md:text-sm">
                  <div><span className="font-semibold uppercase">{t("Opening:")} </span>{money(summary?.opening_balance || 0)}</div>
                  <div><span className="font-semibold uppercase">{t("Debited:")} </span>{money(summary?.total_charged || 0)}</div>
                  <div><span className="font-semibold uppercase">{t("Credited:")} </span>{money(summary?.total_paid || 0)}</div>
                  <div><span className="font-semibold uppercase">{t("Discounts:")} </span>{money(summary?.total_discounts || 0)}</div>
                  <div><span className="font-semibold uppercase">{t("Write-offs:")} </span>{money(summary?.total_written_off || 0)}</div>
                  <div><span className="font-semibold uppercase">{t("Closing:")} </span>{money(summary?.closing_balance || 0)}</div>
                </div>
              </div>

              {/* Period breakdown */}
              <p className="text-xs md:text-sm font-bold uppercase tracking-wide mt-6 mb-2">

                {t("Summary by Year, Term and Grade")}
              </p>
              <div className="w-full max-w-full overflow-x-auto overscroll-x-contain print:overflow-visible">
                <table className="w-full min-w-[680px] print:min-w-0 border-collapse text-xs md:text-sm">
                  <thead>
                    <tr className="bg-muted/60">
                      <th className="border border-border px-2 py-1.5 text-left">{t("Year")}</th>
                      <th className="border border-border px-2 py-1.5 text-left">{t("Term")}</th>
                      <th className="border border-border px-2 py-1.5 text-left">{t("Grade")}</th>
                      <th className="border border-border px-2 py-1.5 text-right">{t("Debited (KES)")}</th>
                      <th className="border border-border px-2 py-1.5 text-right">{t("Credited (KES)")}</th>
                      <th className="border border-border px-2 py-1.5 text-right">{t("Discounts (KES)")}</th>
                      <th className="border border-border px-2 py-1.5 text-right">{t("Balance (KES)")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {breakdown.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="border border-border px-2 py-6 text-center text-muted-foreground">

                          {t("Nothing to summarise yet")}
                        </td>
                      </tr>
                    ) : (
                      breakdown.map((b, i) => (
                        <tr key={`${b.academic_year}-${b.term}-${b.grade_name}-${i}`}>
                          <td className="border border-border px-2 py-1.5">{b.academic_year || "-"}</td>
                          <td className="border border-border px-2 py-1.5">{termLabel(b.term)}</td>
                          <td className="border border-border px-2 py-1.5">{b.grade_name || "-"}</td>
                          <td className="border border-border px-2 py-1.5 text-right">{money(b.total_charged)}</td>
                          <td className="border border-border px-2 py-1.5 text-right">{money(b.total_paid)}</td>
                          <td className="border border-border px-2 py-1.5 text-right">{money(b.total_discounts)}</td>
                          <td className="border border-border px-2 py-1.5 text-right font-medium">{money(b.balance)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <p className="text-[11px] text-muted-foreground mt-5">

                {t("Entries shown:")} {lines.length}  {t("of")} {summary?.entry_count || 0}  {t("· Learners covered:")} {summary?.learner_count || 0}
                {(summary?.entry_count || 0) > lines.length ? " · Narrow the filters to see the remaining entries." : ""}
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
