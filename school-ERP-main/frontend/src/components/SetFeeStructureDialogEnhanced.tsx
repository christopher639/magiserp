import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, FileText, Home, Building2, RefreshCw } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import type { Database } from "@/integrations/azure/types";
import { useLanguage } from "@/contexts/LanguageContext";

type Term = Database["public"]["Enums"]["term"];
type BoardingStatus = Database["public"]["Enums"]["boarding_status"];

interface FeeItem {
  item_name: string;
  amount: number;
  description?: string;
  is_optional: boolean;
}

interface TermFees {
  term_1: FeeItem[];
  term_2: FeeItem[];
  term_3: FeeItem[];
}

interface SetFeeStructureDialogEnhancedProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
  existingStructure?: any;
}

export function SetFeeStructureDialogEnhanced({
  open,
  onOpenChange,
  onSuccess,
  existingStructure,
}: SetFeeStructureDialogEnhancedProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [grades, setGrades] = useState<any[]>([]);
  const [academicYears, setAcademicYears] = useState<any[]>([]);
  const [selectedGrade, setSelectedGrade] = useState("");
  const [selectedYear, setSelectedYear] = useState("");
  const [selectedBoardingStatus, setSelectedBoardingStatus] = useState<string>("all");
  const [regenerateInvoices, setRegenerateInvoices] = useState(false);
  const [termFees, setTermFees] = useState<TermFees>({
    term_1: [{ item_name: "", amount: 0, description: "", is_optional: false }],
    term_2: [{ item_name: "", amount: 0, description: "", is_optional: false }],
    term_3: [{ item_name: "", amount: 0, description: "", is_optional: false }],
  });

  useEffect(() => {
    if (open) {
      fetchGrades();
      fetchAcademicYears();
      
      if (existingStructure) {
        // Load existing structure for editing
        setSelectedGrade(existingStructure.gradeId);
        setSelectedYear(existingStructure.academicYear);
        setSelectedBoardingStatus(existingStructure.boarding_status || "all");
        
        // Load fee items for the specific term
        if (existingStructure.fee_structure_items) {
          const items = existingStructure.fee_structure_items.map((item: any) => ({
            item_name: item.item_name,
            amount: Number(item.amount),
            description: item.description || "",
            is_optional: item.is_optional || false,
          }));
          
          setTermFees(prev => ({
            ...prev,
            [existingStructure.term]: items.length > 0 ? items : [{ item_name: "", amount: 0, description: "", is_optional: false }]
          }));
        }
      } else {
        // Reset for new structure
        setSelectedGrade("");
        setSelectedYear("");
        setSelectedBoardingStatus("all");
        setTermFees({
          term_1: [{ item_name: "", amount: 0, description: "", is_optional: false }],
          term_2: [{ item_name: "", amount: 0, description: "", is_optional: false }],
          term_3: [{ item_name: "", amount: 0, description: "", is_optional: false }],
        });
      }
    }
  }, [open, existingStructure]);

  // Auto-fill when grade, year and boarding status are selected
  useEffect(() => {
    if (open && selectedGrade && selectedYear && !existingStructure) {
      fetchExistingFeeStructures();
    }
  }, [selectedGrade, selectedYear, selectedBoardingStatus, open, existingStructure]);

  const fetchExistingFeeStructures = async () => {
    if (!selectedGrade || !selectedYear) return;

    let query = azureApi
      .from("fee_structures")
      .select(`*, fee_structure_items(*)`)
      .eq("grade_id", selectedGrade)
      .eq("academic_year", selectedYear);

    // Filter by boarding status
    if (selectedBoardingStatus === "all") {
      query = query.is("boarding_status", null);
    } else {
      query = query.eq("boarding_status", selectedBoardingStatus as BoardingStatus);
    }

    const { data } = await query;

    if (data && data.length > 0) {
      const newTermFees: TermFees = {
        term_1: [{ item_name: "", amount: 0, description: "", is_optional: false }],
        term_2: [{ item_name: "", amount: 0, description: "", is_optional: false }],
        term_3: [{ item_name: "", amount: 0, description: "", is_optional: false }],
      };

      data.forEach((structure: any) => {
        const term = structure.term as Term;
        if (structure.fee_structure_items && structure.fee_structure_items.length > 0) {
          newTermFees[term] = structure.fee_structure_items.map((item: any) => ({
            item_name: item.item_name,
            amount: Number(item.amount),
            description: item.description || "",
            is_optional: item.is_optional || false,
          }));
        }
      });

      setTermFees(newTermFees);
    } else {
      // Reset if no existing structures found
      setTermFees({
        term_1: [{ item_name: "", amount: 0, description: "", is_optional: false }],
        term_2: [{ item_name: "", amount: 0, description: "", is_optional: false }],
        term_3: [{ item_name: "", amount: 0, description: "", is_optional: false }],
      });
    }
  };

  const fetchGrades = async () => {
    const { data } = await azureApi.from("grades").select("*").order("name");
    setGrades(data || []);
  };

  const fetchAcademicYears = async () => {
    const { data } = await azureApi.from("academic_years").select("*").order("year", { ascending: false });
    setAcademicYears(data || []);
  };

  const addFeeItem = (term: Term) => {
    setTermFees(prev => ({
      ...prev,
      [term]: [...prev[term], { item_name: "", amount: 0, description: "", is_optional: false }]
    }));
  };

  const removeFeeItem = (term: Term, index: number) => {
    setTermFees(prev => ({
      ...prev,
      [term]: prev[term].filter((_, i) => i !== index)
    }));
  };

  const updateFeeItem = (term: Term, index: number, field: keyof FeeItem, value: any) => {
    setTermFees(prev => ({
      ...prev,
      [term]: prev[term].map((item, i) => 
        i === index ? { ...item, [field]: value } : item
      )
    }));
  };

  const calculateTermTotal = (term: Term) => {
    return termFees[term].reduce((sum, item) => sum + Number(item.amount), 0);
  };

  const handleSubmit = async () => {
    if (!selectedGrade || !selectedYear) {
      toast({
        title: t("Error"),
        description: t("Please select grade and academic year"),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);

      if (existingStructure) {
        // Update existing fee structure
        const term = existingStructure.term;
        const items = termFees[term].filter(item => item.item_name && item.amount > 0);
        
        if (items.length === 0) {
          toast({
            title: t("Error"),
            description: t("Please add at least one fee item"),
            variant: "destructive",
          });
          setLoading(false);
          return;
        }

        const totalAmount = items.reduce((sum, item) => sum + Number(item.amount), 0);

        // Update fee structure
        const { error: structureError } = await azureApi
          .from("fee_structures")
          .update({
            amount: totalAmount,
            description: `Fee structure for ${term.replace("_", " ").toUpperCase()}`,
          })
          .eq("id", existingStructure.id);

        if (structureError) throw structureError;

        // Delete old items
        const { error: deleteError } = await azureApi
          .from("fee_structure_items")
          .delete()
          .eq("fee_structure_id", existingStructure.id);

        if (deleteError) throw deleteError;

        // Insert new items
        const itemsToInsert = items.map((item, index) => ({
          fee_structure_id: existingStructure.id,
          item_name: item.item_name,
          amount: item.amount,
          description: item.description,
          is_optional: item.is_optional,
          display_order: index,
        }));

        const { error: itemsError } = await azureApi
          .from("fee_structure_items")
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;

        toast({
          title: t("Success"),
          description: t("Fee structure updated successfully"),
        });
      } else {
        // Create or Update fee structures for each term (upsert logic)
        const terms: Term[] = ["term_1", "term_2", "term_3"];
        
        for (const term of terms) {
          const items = termFees[term].filter(item => item.item_name && item.amount > 0);
          
          if (items.length === 0) continue;

          const totalAmount = items.reduce((sum, item) => sum + Number(item.amount), 0);

          // Determine boarding_status value (null for "all")
          const boardingStatusValue = selectedBoardingStatus === "all" ? null : selectedBoardingStatus as BoardingStatus;

          // Check if fee structure already exists for this grade/year/term/boarding_status
          let existingQuery = azureApi
            .from("fee_structures")
            .select("id")
            .eq("grade_id", selectedGrade)
            .eq("academic_year", selectedYear)
            .eq("term", term);

          if (boardingStatusValue === null) {
            existingQuery = existingQuery.is("boarding_status", null);
          } else {
            existingQuery = existingQuery.eq("boarding_status", boardingStatusValue);
          }

          const { data: existingStructure } = await existingQuery.maybeSingle();

          let structureId: string;

          if (existingStructure) {
            // Update existing structure
            const { error: updateError } = await azureApi
              .from("fee_structures")
              .update({
                amount: totalAmount,
                description: `Fee structure for ${term.replace("_", " ").toUpperCase()}${boardingStatusValue ? ` (${boardingStatusValue === 'day_scholar' ? 'Day Scholar' : 'Boarder'})` : ''}`,
              })
              .eq("id", existingStructure.id);

            if (updateError) throw updateError;

            // Delete existing items
            const { error: deleteError } = await azureApi
              .from("fee_structure_items")
              .delete()
              .eq("fee_structure_id", existingStructure.id);

            if (deleteError) throw deleteError;

            structureId = existingStructure.id;
          } else {
            // Insert new fee structure
            const { data: structure, error: structureError } = await azureApi
              .from("fee_structures")
              .insert({
                grade_id: selectedGrade,
                academic_year: selectedYear,
                term: term,
                amount: totalAmount,
                boarding_status: boardingStatusValue,
                description: `Fee structure for ${term.replace("_", " ").toUpperCase()}${boardingStatusValue ? ` (${boardingStatusValue === 'day_scholar' ? 'Day Scholar' : 'Boarder'})` : ''}`,
              })
              .select()
              .single();

            if (structureError) throw structureError;
            structureId = structure.id;
          }

          // Insert fee structure items
          const itemsToInsert = items.map((item, index) => ({
            fee_structure_id: structureId,
            item_name: item.item_name,
            amount: item.amount,
            description: item.description,
            is_optional: item.is_optional,
            display_order: index,
          }));

          const { error: itemsError } = await azureApi
            .from("fee_structure_items")
            .insert(itemsToInsert);

          if (itemsError) throw itemsError;
        }

        // Regenerate invoices if requested
        if (regenerateInvoices) {
          const boardingStatusValue = selectedBoardingStatus === "all" ? null : selectedBoardingStatus as BoardingStatus;
          
          // Get affected learners (those in this grade with matching boarding status)
          let learnersQuery = azureApi
            .from("learners")
            .select("id, current_grade_id, current_stream_id")
            .eq("current_grade_id", selectedGrade)
            .eq("status", "active");
          
          if (boardingStatusValue !== null) {
            learnersQuery = learnersQuery.eq("boarding_status", boardingStatusValue);
          }
          
          const { data: affectedLearners } = await learnersQuery;
          
          if (affectedLearners && affectedLearners.length > 0) {
            // Regenerate invoices for each term and learner
            for (const term of terms) {
              const items = termFees[term].filter(item => item.item_name && item.amount > 0);
              if (items.length === 0) continue;
              
              await azureApi.rpc("bulk_generate_term_invoices", {
                p_academic_year: selectedYear,
                p_term: term,
                p_grade_id: selectedGrade,
              });
            }
          }
        }

        toast({
          title: t("Success"),
          description: regenerateInvoices 
            ? "Fee structures saved and invoices regenerated successfully" 
            : "Fee structures saved successfully",
        });
      }

      onSuccess?.();
      onOpenChange(false);
      resetForm();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setSelectedGrade("");
    setSelectedYear("");
    setSelectedBoardingStatus("all");
    setRegenerateInvoices(false);
    setTermFees({
      term_1: [{ item_name: "", amount: 0, description: "", is_optional: false }],
      term_2: [{ item_name: "", amount: 0, description: "", is_optional: false }],
      term_3: [{ item_name: "", amount: 0, description: "", is_optional: false }],
    });
  };

  const renderTermSection = (term: Term, termLabel: string) => (
    <Card key={term} className="border border-border">
      <CardHeader className="bg-muted/50 py-4">
        <CardTitle className="text-base flex items-center justify-between text-foreground">
          <span className="flex items-center gap-2">
            <FileText className="h-4 w-4" />
            {termLabel}
          </span>
          <span className="font-mono text-sm">

            {t("Total: KSh")} {calculateTermTotal(term).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 pt-4">
        {termFees[term].map((item, index) => (
          <div key={index} className="grid gap-4 p-4 border border-border rounded-lg bg-background">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label className="text-foreground">{t("Fee Item *")}</Label>
                <Input
                  placeholder={t("e.g., Tuition Fee")}
                  value={item.item_name}
                  onChange={(e) => updateFeeItem(term, index, "item_name", e.target.value)}
                  className="text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">{t("Amount *")}</Label>
                <Input
                  type="number"
                  placeholder="0.00"
                  value={item.amount || ""}
                  onChange={(e) => updateFeeItem(term, index, "amount", parseFloat(e.target.value) || 0)}
                  className="text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">{t("Description")}</Label>
                <Input
                  placeholder={t("Optional details")}
                  value={item.description}
                  onChange={(e) => updateFeeItem(term, index, "description", e.target.value)}
                  className="text-foreground"
                />
              </div>
            </div>
            {termFees[term].length > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => removeFeeItem(term, index)}
                className="w-fit text-destructive"
              >
                <Trash2 className="h-4 w-4 mr-2" />

                {t("Remove")}
              </Button>
            )}
          </div>
        ))}
        <Button
          type="button"
          variant="outline"
          onClick={() => addFeeItem(term)}
          className="w-full"
        >
          <Plus className="h-4 w-4 mr-2" />

          {t("Add Fee Item")}
        </Button>
      </CardContent>
    </Card>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {existingStructure ? "Edit Fee Structure" : "Set Fee Structure - PDF-Style Editor"}
          </DialogTitle>
          <DialogDescription>
            {existingStructure 
              ? `Update fee structure for ${existingStructure.term.replace("_", " ").toUpperCase()} - ${existingStructure.academicYear}`
              : "Create detailed term-wise fee structures for a grade"
            }
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Grade, Year and Boarding Status Selection */}
          <div className="grid gap-4 md:grid-cols-3 p-4 border border-border rounded-lg bg-muted/30">
            <div className="space-y-2">
              <Label className="text-foreground">{t("Grade / Class *")}</Label>
              <Select 
                value={selectedGrade} 
                onValueChange={setSelectedGrade}
                disabled={!!existingStructure}
              >
                <SelectTrigger className="text-foreground">
                  <SelectValue placeholder={t("Select grade")} />
                </SelectTrigger>
                <SelectContent>
                  {grades.map((grade) => (
                    <SelectItem key={grade.id} value={grade.id}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-foreground">{t("Academic Year *")}</Label>
              <Select 
                value={selectedYear} 
                onValueChange={setSelectedYear}
                disabled={!!existingStructure}
              >
                <SelectTrigger className="text-foreground">
                  <SelectValue placeholder={t("Select year")} />
                </SelectTrigger>
                <SelectContent>
                  {academicYears.map((year) => (
                    <SelectItem key={year.id} value={year.year}>
                      {year.year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-foreground">{t("Student Type *")}</Label>
              <Select 
                value={selectedBoardingStatus} 
                onValueChange={setSelectedBoardingStatus}
                disabled={!!existingStructure}
              >
                <SelectTrigger className="text-foreground">
                  <SelectValue placeholder={t("Select type")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">
                    <div className="flex items-center gap-2">
                      <span>{t("All Students")}</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="day_scholar">
                    <div className="flex items-center gap-2">
                      <Home className="h-4 w-4 text-blue-500" />
                      <span>{t("Day Scholar")}</span>
                    </div>
                  </SelectItem>
                  <SelectItem value="boarder">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-purple-500" />
                      <span>{t("Boarder")}</span>
                    </div>
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {selectedBoardingStatus === "all" 
                  ? "Applies to all students unless specific structure exists" 
                  : selectedBoardingStatus === "day_scholar"
                    ? "Only for day scholars"
                    : "Only for boarding students"}
              </p>
            </div>
          </div>

          {/* Boarding Status Badge */}
          {selectedBoardingStatus !== "all" && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-muted/50 border border-border">
              {selectedBoardingStatus === "day_scholar" ? (
                <>
                  <Home className="h-4 w-4 text-blue-500" />
                  <span className="text-sm font-medium">{t("Creating fee structure for")} <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">{t("Day Scholars")}</Badge></span>
                </>
              ) : (
                <>
                  <Building2 className="h-4 w-4 text-purple-500" />
                  <span className="text-sm font-medium">{t("Creating fee structure for")} <Badge variant="outline" className="bg-purple-50 text-purple-700 border-purple-200">{t("Boarders")}</Badge></span>
                </>
              )}
            </div>
          )}

          <Separator />

          {/* Term Sections */}
          <div className="space-y-6">
            {existingStructure ? (
              // When editing, only show the specific term
              renderTermSection(existingStructure.term as Term, existingStructure.term.replace("_", " ").toUpperCase())
            ) : (
              // When creating, show all terms
              <>
                {renderTermSection("term_1", "TERM 1")}
                {renderTermSection("term_2", "TERM 2")}
                {renderTermSection("term_3", "TERM 3")}
              </>
            )}
          </div>

          {/* Grand Total - Only show when creating all terms */}
          {!existingStructure && (
            <Card className="border border-border bg-muted/30">
              <CardContent className="pt-6">
                <div className="flex justify-between items-center">
                  <span className="text-base font-semibold text-foreground">{t("TOTAL ANNUAL FEES")}</span>
                  <span className="text-xl font-bold text-foreground font-mono">

                    {t("KSh")} {(calculateTermTotal("term_1") + calculateTermTotal("term_2") + calculateTermTotal("term_3")).toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Regenerate Invoices Option */}
          <div className="flex items-center space-x-2 p-4 border border-border rounded-lg bg-muted/30">
            <Checkbox
              id="regenerate-invoices"
              checked={regenerateInvoices}
              onCheckedChange={(checked) => setRegenerateInvoices(checked === true)}
            />
            <div className="flex-1">
              <label
                htmlFor="regenerate-invoices"
                className="text-sm font-medium leading-none cursor-pointer"
              >

                {t("Regenerate affected invoices")}
              </label>
              <p className="text-xs text-muted-foreground mt-1">

                {t("Automatically update existing invoices for learners in this grade with the new fee amounts")}
              </p>
            </div>
            <RefreshCw className="h-4 w-4 text-muted-foreground" />
          </div>

          {/* Actions */}
          <div className="flex justify-end gap-4">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>

              {t("Cancel")}
            </Button>
            <Button onClick={handleSubmit} disabled={loading}>
              {loading ? "Saving..." : "Save Fee Structure"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
