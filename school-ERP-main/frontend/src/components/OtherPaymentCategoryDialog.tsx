import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, ChevronDown, ChevronRight } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useGrades } from "@/hooks/useGrades";
import { formatCurrency } from "@/lib/currency";
import type { OtherPaymentCategory } from "@/hooks/useOtherPaymentCategories";
import { useLanguage } from "@/contexts/LanguageContext";

interface GradeAmountEntry {
  gradeId: string;
  gradeName: string;
  enabled: boolean;
  amount: string;
}

interface OtherPaymentCategoryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  category?: OtherPaymentCategory | null;
  onSave: (data: {
    name: string;
    amount: number;
    description?: string;
    is_per_term?: boolean;
    gradeAmounts?: { gradeId: string; amount: number }[];
  }) => Promise<void>;
}

export function OtherPaymentCategoryDialog({
  open,
  onOpenChange,
  category,
  onSave,
}: OtherPaymentCategoryDialogProps) {
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");
  const [defaultAmount, setDefaultAmount] = useState("");
  const [description, setDescription] = useState("");
  const [isPerTerm, setIsPerTerm] = useState(false);
  const [gradeApplicability, setGradeApplicability] = useState<"all" | "specific">("all");
  const [gradeAmountsOpen, setGradeAmountsOpen] = useState(false);
  const [gradeAmounts, setGradeAmounts] = useState<GradeAmountEntry[]>([]);

  const { grades, loading: gradesLoading } = useGrades();

  // Initialize grade amounts when grades load or dialog opens
  useEffect(() => {
    if (open && grades.length > 0) {
      const existingGradeAmounts = category?.grade_amounts || [];
      const hasGradeAmounts = existingGradeAmounts.length > 0;
      
      setGradeApplicability(hasGradeAmounts ? "specific" : "all");
      setGradeAmountsOpen(hasGradeAmounts);

      const entries: GradeAmountEntry[] = grades.map((grade) => {
        const existing = existingGradeAmounts.find((ga) => ga.grade_id === grade.id);
        return {
          gradeId: grade.id,
          gradeName: grade.name,
          enabled: !!existing,
          amount: existing ? existing.amount.toString() : "",
        };
      });
      setGradeAmounts(entries);

      if (category) {
        setName(category.name);
        setDefaultAmount(category.amount.toString());
        setDescription(category.description || "");
        setIsPerTerm(category.is_per_term);
      } else {
        setName("");
        setDefaultAmount("");
        setDescription("");
        setIsPerTerm(false);
      }
    }
  }, [open, category, grades]);

  const handleGradeToggle = (gradeId: string, checked: boolean) => {
    setGradeAmounts((prev) =>
      prev.map((ga) =>
        ga.gradeId === gradeId
          ? { ...ga, enabled: checked, amount: checked ? (ga.amount || defaultAmount) : "" }
          : ga
      )
    );
  };

  const handleGradeAmountChange = (gradeId: string, amount: string) => {
    setGradeAmounts((prev) =>
      prev.map((ga) => (ga.gradeId === gradeId ? { ...ga, amount } : ga))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !defaultAmount) return;

    // Validate: if specific grades selected, at least one must be enabled
    if (gradeApplicability === "specific") {
      const hasEnabledGrades = gradeAmounts.some((ga) => ga.enabled);
      if (!hasEnabledGrades) {
        return; // Don't submit if no grades selected
      }
    }

    setLoading(true);
    try {
      const enabledGrades = gradeApplicability === "specific"
        ? gradeAmounts
            .filter((ga) => ga.enabled)
            .map((ga) => ({ 
              gradeId: ga.gradeId, 
              amount: ga.amount ? parseFloat(ga.amount) : parseFloat(defaultAmount) 
            }))
        : [];

      await onSave({
        name: name.trim(),
        amount: parseFloat(defaultAmount),
        description: description.trim() || undefined,
        is_per_term: isPerTerm,
        gradeAmounts: enabledGrades,
      });
      onOpenChange(false);
    } finally {
      setLoading(false);
    }
  };

  const enabledGradesCount = gradeAmounts.filter((ga) => ga.enabled).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-xl sm:max-w-2xl max-h-[90vh] flex flex-col p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-4 pt-4 pb-2 sm:px-6 sm:pt-6 shrink-0">
          <DialogTitle className="text-base sm:text-lg">{category ? "Edit" : "Create"}  {t("Payment Category")}</DialogTitle>
          <DialogDescription className="text-xs sm:text-sm">

            {t("Define a payment category. Select which grades it applies to and set custom amounts per grade.")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <ScrollArea className="flex-1 px-4 sm:px-6">
            <div className="space-y-3 sm:space-y-4 pb-4 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-sm">{t("Category Name *")}</Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={t("e.g., Transport Fee, Book Fee")}
                  className="h-9"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="amount" className="text-sm">{t("Default Amount (KSh) *")}</Label>
                <Input
                  id="amount"
                  type="number"
                  min="0"
                  step="0.01"
                  value={defaultAmount}
                  onChange={(e) => setDefaultAmount(e.target.value)}
                  placeholder={t("Enter default amount")}
                  className="h-9"
                  required
                />
                <p className="text-xs text-muted-foreground">

                  {t("Used when \"All Grades\" is selected or as fallback")}
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="description" className="text-sm">{t("Description")}</Label>
                <Textarea
                  id="description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={t("Optional description")}
                  rows={2}
                  className="min-h-[60px] resize-none"
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                <div>
                  <Label htmlFor="is_per_term" className="cursor-pointer">

                    {t("Per Term Fee")}
                  </Label>
                  <p className="text-xs text-muted-foreground">

                    {t("If enabled, this fee applies each term instead of once per year")}
                  </p>
                </div>
                <Switch
                  id="is_per_term"
                  checked={isPerTerm}
                  onCheckedChange={setIsPerTerm}
                />
              </div>

              {/* Grade Applicability */}
              <div className="border rounded-lg">
                <div className="p-3 border-b bg-muted/50">
                  <Label className="font-medium">{t("Applies To")}</Label>
                  <p className="text-xs text-muted-foreground">

                    {t("Select which grades this fee category applies to")}
                  </p>
                </div>
                
                <div className="p-3 space-y-3">
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="all-grades"
                      checked={gradeApplicability === "all"}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setGradeApplicability("all");
                          setGradeAmountsOpen(false);
                        }
                      }}
                    />
                    <Label htmlFor="all-grades" className="cursor-pointer text-sm">

                      {t("All Grades (default amount:")} {formatCurrency(parseFloat(defaultAmount) || 0)})
                    </Label>
                  </div>
                  
                  <div className="flex items-center gap-3">
                    <Checkbox
                      id="specific-grades"
                      checked={gradeApplicability === "specific"}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setGradeApplicability("specific");
                          setGradeAmountsOpen(true);
                        }
                      }}
                    />
                    <Label htmlFor="specific-grades" className="cursor-pointer text-sm">

                      {t("Specific Grades Only")}
                    </Label>
                  </div>
                </div>

                {gradeApplicability === "specific" && (
                  <Collapsible open={gradeAmountsOpen} onOpenChange={setGradeAmountsOpen}>
                    <CollapsibleTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        className="w-full flex items-center justify-between p-3 h-auto border-t"
                      >
                        <span className="text-sm">
                          {enabledGradesCount > 0
                            ? `${enabledGradesCount} grade${enabledGradesCount > 1 ? "s" : ""} selected`
                            : "Select grades (required)"}
                        </span>
                        {gradeAmountsOpen ? (
                          <ChevronDown className="h-4 w-4" />
                        ) : (
                          <ChevronRight className="h-4 w-4" />
                        )}
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <ScrollArea className="h-[250px] border-t">
                        <div className="p-3 pt-2 space-y-2">
                          {gradesLoading ? (
                            <div className="flex items-center justify-center py-4">
                              <Loader2 className="h-4 w-4 animate-spin" />
                            </div>
                          ) : grades.length === 0 ? (
                            <p className="text-sm text-muted-foreground text-center py-2">

                              {t("No grades found")}
                            </p>
                          ) : (
                            gradeAmounts.map((ga) => (
                              <div
                                key={ga.gradeId}
                                className="flex items-center gap-2 sm:gap-3 p-2 rounded-md hover:bg-muted/50"
                              >
                                <Checkbox
                                  id={`grade-${ga.gradeId}`}
                                  checked={ga.enabled}
                                  onCheckedChange={(checked) =>
                                    handleGradeToggle(ga.gradeId, checked as boolean)
                                  }
                                />
                                <Label
                                  htmlFor={`grade-${ga.gradeId}`}
                                  className="flex-1 cursor-pointer text-sm truncate"
                                >
                                  {ga.gradeName}
                                </Label>
                                {ga.enabled && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <span className="text-xs text-muted-foreground hidden sm:inline">{t("KSh")}</span>
                                    <Input
                                      type="number"
                                      min="0"
                                      step="0.01"
                                      value={ga.amount}
                                      onChange={(e) =>
                                        handleGradeAmountChange(ga.gradeId, e.target.value)
                                      }
                                      placeholder={defaultAmount || "default"}
                                      className="w-20 sm:w-24 h-7 text-sm"
                                    />
                                  </div>
                                )}
                              </div>
                            ))
                          )}
                        </div>
                      </ScrollArea>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>

              {/* Preview of amounts */}
              {gradeApplicability === "specific" && enabledGradesCount > 0 && (
                <div className="p-3 bg-muted/50 rounded-lg space-y-1">
                  <p className="text-xs font-medium text-muted-foreground mb-2">

                    {t("This fee applies only to:")}
                  </p>
                  {gradeAmounts
                    .filter((ga) => ga.enabled)
                    .map((ga) => (
                      <div key={ga.gradeId} className="flex justify-between text-sm">
                        <span>{ga.gradeName}</span>
                        <span className="font-medium">
                          {formatCurrency(parseFloat(ga.amount) || parseFloat(defaultAmount) || 0)}
                        </span>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </ScrollArea>

          <DialogFooter className="px-4 py-3 sm:px-6 border-t flex-row gap-2 sm:gap-0 shrink-0 bg-background">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="flex-1 sm:flex-none h-9">

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={loading || !name.trim() || !defaultAmount || (gradeApplicability === "specific" && enabledGradesCount === 0)} className="flex-1 sm:flex-none h-9">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {category ? "Update" : "Create"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
