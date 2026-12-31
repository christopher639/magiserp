import { useEffect, useState } from "react";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/currency";
import { useOtherPaymentCategories } from "@/hooks/useOtherPaymentCategories";
import { AlertTriangle } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface LearnerOtherPaymentsSelectorProps {
  selectedCategoryIds: string[];
  onSelectionChange: (categoryIds: string[]) => void;
  showTransportReminder?: boolean;
  gradeId?: string; // Optional grade ID to show grade-specific amounts
}

export function LearnerOtherPaymentsSelector({
  selectedCategoryIds = [],
  onSelectionChange,
  showTransportReminder = false,
  gradeId,
}: LearnerOtherPaymentsSelectorProps) {
  const { t } = useLanguage();
  const { categories, loading, getAmountForGrade, isCategoryApplicableToGrade } = useOtherPaymentCategories();

  // Ensure selectedCategoryIds is always an array
  const safeSelectedIds = Array.isArray(selectedCategoryIds) ? selectedCategoryIds : [];

  // Filter categories to only show those applicable to the learner's grade
  const applicableCategories = categories.filter((category) => {
    if (!gradeId) return true; // Show all if no grade selected yet
    return isCategoryApplicableToGrade(category, gradeId);
  });

  const handleToggle = (categoryId: string) => {
    if (safeSelectedIds.includes(categoryId)) {
      onSelectionChange(safeSelectedIds.filter((id) => id !== categoryId));
    } else {
      onSelectionChange([...safeSelectedIds, categoryId]);
    }
  };

  // Calculate total using grade-specific amounts if gradeId is provided
  const getDisplayAmount = (category: any): number => {
    if (gradeId) {
      return getAmountForGrade(category, gradeId);
    }
    return category.amount;
  };

  const totalAmount = applicableCategories
    .filter((c) => c.is_active && safeSelectedIds.includes(c.id))
    .reduce((sum, c) => sum + getDisplayAmount(c), 0);

  if (loading) {
    return (
      <div className="space-y-2">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10 w-full" />
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="p-4 bg-muted/50 rounded-lg border">
        <p className="text-sm text-muted-foreground text-center">

          {t("No other payment categories created yet.")}
        </p>
        <p className="text-xs text-muted-foreground text-center mt-1">

          {t("Create them in Finance → Other Payments.")}
        </p>
      </div>
    );
  }

  if (applicableCategories.length === 0) {
    return (
      <div className="p-4 bg-muted/50 rounded-lg border">
        <p className="text-sm text-muted-foreground text-center">

          {t("No additional fee categories available for this grade.")}
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 bg-muted/50 rounded-lg border space-y-3">
      <div className="flex items-center justify-between">
        <Label className="font-medium text-sm">{t("Additional Fees")}</Label>
        {totalAmount > 0 && (
          <span className="text-xs font-medium text-foreground">

            {t("Total:")} {formatCurrency(totalAmount)}
          </span>
        )}
      </div>
      <p className="text-xs text-muted-foreground">

        {t("Select additional fee categories that apply to this learner")}
      </p>
      
      {showTransportReminder && (
        <div className="flex items-start gap-2 p-2 bg-warning/10 border border-warning/30 rounded-md">
          <AlertTriangle className="h-4 w-4 text-warning mt-0.5 flex-shrink-0" />
          <p className="text-xs text-warning-foreground">
            <span className="font-medium">{t("Reminder:")}</span>  {t("This learner uses school bus transport. Please select the appropriate transport fee from the list below.")}
          </p>
        </div>
      )}
      
      <div className="grid gap-2">
        {applicableCategories.map((category) => {
          const displayAmount = getDisplayAmount(category);
          const hasGradeSpecificAmount = gradeId && category.grade_amounts?.some(
            (ga) => ga.grade_id === gradeId
          );

            const isDisabled = !category.is_active;
          
          return (
            <div
              key={category.id}
                className="flex items-center justify-between p-2 rounded-md hover:bg-muted/80 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Checkbox
                  id={`category-${category.id}`}
                  checked={safeSelectedIds.includes(category.id)}
                  onCheckedChange={() => handleToggle(category.id)}
                    disabled={isDisabled}
                />
                <div>
                  <Label
                    htmlFor={`category-${category.id}`}
                      className={
                        isDisabled
                          ? "cursor-not-allowed text-sm font-normal text-muted-foreground"
                          : "cursor-pointer text-sm font-normal"
                      }
                  >
                    {category.name}
                  </Label>
                  {category.description && (
                    <p className="text-xs text-muted-foreground">{category.description}</p>
                  )}
                    {isDisabled && (
                      <p className="text-xs text-muted-foreground">{t("Inactive")}</p>
                    )}
                </div>
              </div>
              <div className="text-right">
                  <span className={isDisabled ? "text-sm text-muted-foreground" : "text-sm font-medium"}>
                    {formatCurrency(displayAmount)}
                  </span>
                {hasGradeSpecificAmount && (
                  <p className="text-xs text-muted-foreground">{t("grade rate")}</p>
                )}
                {category.is_per_term && (
                  <p className="text-xs text-muted-foreground">{t("per term")}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
