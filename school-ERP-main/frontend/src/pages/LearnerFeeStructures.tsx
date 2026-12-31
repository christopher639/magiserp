import { useState, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import { Card, CardContent } from "@/components/ui/card";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Search } from "lucide-react";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { useLanguage } from "@/contexts/LanguageContext";

let feeStructuresCache: { structures: any[]; academicYear: string } | null = null;

export default function LearnerFeeStructures() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const { schoolInfo } = usePublicSchoolInfo();
  const { learnerDetails } = useOutletContext<any>();

  const [loading, setLoading] = useState(!feeStructuresCache);
  const [feeStructures, setFeeStructures] = useState<any[]>(feeStructuresCache?.structures || []);
  const [filteredStructures, setFilteredStructures] = useState<any[]>(feeStructuresCache?.structures || []);
  const [currentAcademicYear, setCurrentAcademicYear] = useState<string>(feeStructuresCache?.academicYear || "");
  
  const [selectedGrade, setSelectedGrade] = useState<string>("all");
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [selectedTerm, setSelectedTerm] = useState<string>("all");
  const [selectedBoardingStatus, setSelectedBoardingStatus] = useState<string>("all");

  useEffect(() => {
    fetchData();
  }, []);

  // Set default filters based on learner's details
  useEffect(() => {
    if (learnerDetails && currentAcademicYear) {
      // Set learner's grade
      if (learnerDetails.current_grade_id) {
        setSelectedGrade(learnerDetails.current_grade_id);
      }
      // Set current academic year
      if (currentAcademicYear) {
        setSelectedYear(currentAcademicYear);
      }
      // Set learner's boarding status
      if (learnerDetails.boarding_status) {
        setSelectedBoardingStatus(learnerDetails.boarding_status);
      }
    }
  }, [learnerDetails, currentAcademicYear]);

  useEffect(() => {
    applyFilters();
  }, [selectedGrade, selectedYear, selectedTerm, selectedBoardingStatus, feeStructures]);

  const fetchData = async () => {
    try {
      const { data: periodData } = await azureApi
        .from("academic_periods")
        .select("academic_year")
        .eq("is_current", true)
        .maybeSingle();

      if (periodData) setCurrentAcademicYear(periodData.academic_year);

      const { data: structuresData, error: structuresError } = await azureApi
        .from("fee_structures")
        .select(`
          *,
          grade:grades(id, name),
          items:fee_structure_items(*)
        `)
        .order("academic_year", { ascending: false });

      if (structuresError) throw structuresError;

      setFeeStructures(structuresData || []);
      setFilteredStructures(structuresData || []);
      feeStructuresCache = { structures: structuresData || [], academicYear: periodData?.academic_year || "" };
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = () => {
    let filtered = [...feeStructures];

    if (selectedGrade !== "all") {
      filtered = filtered.filter((s) => s.grade_id === selectedGrade);
    }

    if (selectedYear !== "all") {
      filtered = filtered.filter((s) => s.academic_year === selectedYear);
    }

    if (selectedTerm !== "all") {
      filtered = filtered.filter((s) => s.term === selectedTerm);
    }

    if (selectedBoardingStatus !== "all") {
      if (selectedBoardingStatus === "general") {
        filtered = filtered.filter((s) => s.boarding_status === null);
      } else {
        filtered = filtered.filter((s) => s.boarding_status === selectedBoardingStatus);
      }
    }

    setFilteredStructures(filtered);
  };


  // Build document-style data: rows of fee items with total amounts
  const rowMap = new Map<string, Record<string, number>>();
  filteredStructures.forEach((s) => {
    const entries: { name: string; amount: number }[] =
      s.items && s.items.length > 0
        ? [...s.items]
            .sort((a: any, b: any) => (a.display_order || 0) - (b.display_order || 0))
            .map((i: any) => ({ name: i.item_name, amount: Number(i.amount) }))
        : [{ name: s.description || "Tuition Fee", amount: Number(s.amount) }];

    entries.forEach((e) => {
      if (!rowMap.has(e.name)) rowMap.set(e.name, {});
      const row = rowMap.get(e.name)!;
      row[s.term] = (row[s.term] || 0) + e.amount;
    });
  });

  const documentRows = Array.from(rowMap.entries()).map(([name, terms]) => ({
    name,
    terms,
    total: Object.values(terms).reduce((a, b) => a + b, 0),
  }));

  const grandTotal = documentRows.reduce((sum, r) => sum + r.total, 0);

  if (loading) {

    return (
      <div className="container mx-auto px-4 py-8">
        <Skeleton className="h-12 w-64 mb-8" />
        <div className="grid gap-4 md:grid-cols-3 mb-6">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-8">
      {/* Document-style fee structure */}
      {filteredStructures.length > 0 ? (
        <Card className="overflow-hidden w-full max-w-full">
          <CardContent className="p-0">
            <div className="bg-background p-2 sm:p-3 md:p-5">
            {/* Document header */}
            <div className="flex items-center gap-2 border-b border-border pb-3 mb-4">
              {schoolInfo?.logo_url && (
                <img src={schoolInfo.logo_url} alt={translatePage("School logo")} className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0" />
              )}
              <div className="min-w-0 text-left">
                <h2 className="text-base sm:text-lg md:text-xl font-bold uppercase tracking-wide truncate">{schoolInfo?.school_name || "School"}</h2>
                {(schoolInfo?.address || schoolInfo?.phone || schoolInfo?.email) && (
                  <p className="text-[11px] sm:text-xs text-muted-foreground truncate">
                    {[schoolInfo?.address, schoolInfo?.phone, schoolInfo?.email].filter(Boolean).join(" | ")}
                  </p>
                )}
                <h3 className="text-sm sm:text-base font-bold uppercase tracking-wide mt-1">{translatePage("Fee Structure")}</h3>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs md:text-sm min-w-[520px]">
                <thead>
                  <tr className="bg-muted">
                    <th className="border border-border px-2 py-2 text-left font-semibold">{translatePage("Fee Item")}</th>
                    <th className="border border-border px-2 py-2 text-right font-semibold">{translatePage("Term 1")}</th>
                    <th className="border border-border px-2 py-2 text-right font-semibold">{translatePage("Term 2")}</th>
                    <th className="border border-border px-2 py-2 text-right font-semibold">{translatePage("Term 3")}</th>
                    <th className="border border-border px-2 py-2 text-right font-semibold">{translatePage("Total")}</th>
                  </tr>
                </thead>
                <tbody>
                  {documentRows.map((row) => (
                    <tr key={row.name}>
                      <td className="border border-border px-2 py-1.5">{row.name}</td>
                      {(["term_1", "term_2", "term_3"] as const).map((term) => (
                        <td key={term} className="border border-border px-2 py-1.5 text-right whitespace-nowrap">
                          {row.terms[term] ? `KES ${row.terms[term].toLocaleString()}` : "-"}
                        </td>
                      ))}
                      <td className="border border-border px-2 py-1.5 text-right font-medium whitespace-nowrap">

                        {translatePage("KES")} {row.total.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted font-semibold">
                    <td className="border border-border px-2 py-2">{translatePage("Total")}</td>
                    {(["term_1", "term_2", "term_3"] as const).map((term) => {
                      const termTotal = documentRows.reduce((sum, row) => sum + (row.terms[term] || 0), 0);
                      return (
                        <td key={term} className="border border-border px-2 py-2 text-right whitespace-nowrap">

                          {translatePage("KES")} {termTotal.toLocaleString()}
                        </td>
                      );
                    })}
                    <td className="border border-border px-2 py-2 text-right whitespace-nowrap">

                      {translatePage("KES")} {grandTotal.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <p className="text-xs text-muted-foreground mt-4 italic">

              {translatePage("All amounts are in Kenyan Shillings (KES).")}
            </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardContent className="py-12">
            <div className="text-center">
              <Search className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-semibold mb-2">{translatePage("No fee structures found")}</h3>
              <p className="text-muted-foreground">

                {translatePage("Try adjusting your filters to see more results")}
              </p>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

