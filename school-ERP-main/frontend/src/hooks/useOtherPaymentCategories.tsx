import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export interface OtherPaymentCategory {
  id: string;
  name: string;
  amount: number;
  description: string | null;
  is_active: boolean;
  is_per_term: boolean;
  created_at: string;
  updated_at: string;
  grade_amounts?: CategoryGradeAmount[];
}

export interface CategoryGradeAmount {
  id: string;
  category_id: string;
  grade_id: string;
  amount: number;
  created_at: string;
  updated_at: string;
}

export interface LearnerOtherPayment {
  id: string;
  learner_id: string;
  category_id: string;
  custom_amount: number | null;
  academic_year: string;
  created_at: string;
  category?: OtherPaymentCategory;
}

export function useOtherPaymentCategories() {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: categories = [], isLoading: loading } = useQuery({
    queryKey: ["otherPaymentCategories"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("other_payment_categories")
        .select("*, grade_amounts:other_payment_category_grades(*)")
        .order("name", { ascending: true });
      if (error) throw error;
      return data as OtherPaymentCategory[];
    },
  });

  const activeCategories = categories.filter((c) => c.is_active);

  const createCategory = useMutation({
    mutationFn: async (category: {
      name: string;
      amount: number;
      description?: string;
      is_per_term?: boolean;
    }) => {
      const { data, error } = await azureApi
        .from("other_payment_categories")
        .insert({
          name: category.name,
          amount: category.amount,
          description: category.description || null,
          is_per_term: category.is_per_term || false,
          // New categories should be immediately selectable in learner dialogs.
          is_active: true,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["otherPaymentCategories"] });
      toast({ title: t("Success"), description: t("Payment category created successfully") });
    },
    onError: (error: any) => {
      toast({
        title: t("Error"),
        description: error.message.includes("duplicate")
          ? "A category with this name already exists"
          : error.message,
        variant: "destructive",
      });
    },
  });

  const updateCategory = useMutation({
    mutationFn: async ({
      id,
      ...updates
    }: {
      id: string;
      name?: string;
      amount?: number;
      description?: string;
      is_active?: boolean;
      is_per_term?: boolean;
    }) => {
      const { data, error } = await azureApi
        .from("other_payment_categories")
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["otherPaymentCategories"] });
      toast({ title: t("Success"), description: t("Payment category updated successfully") });
    },
    onError: (error: any) => {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    },
  });

  const deleteCategory = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await azureApi.from("other_payment_categories").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["otherPaymentCategories"] });
      toast({ title: t("Success"), description: t("Payment category deleted successfully") });
    },
    onError: (error: any) => {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    },
  });

  // Manage grade-specific amounts
  const upsertGradeAmounts = useMutation({
    mutationFn: async ({
      categoryId,
      gradeAmounts,
    }: {
      categoryId: string;
      gradeAmounts: { gradeId: string; amount: number }[];
    }) => {
      // Delete existing grade amounts for this category
      await azureApi
        .from("other_payment_category_grades")
        .delete()
        .eq("category_id", categoryId);

      // Insert new grade amounts
      if (gradeAmounts.length > 0) {
        const { error } = await azureApi
          .from("other_payment_category_grades")
          .insert(
            gradeAmounts.map((ga) => ({
              category_id: categoryId,
              grade_id: ga.gradeId,
              amount: ga.amount,
            }))
          );
        if (error) throw error;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["otherPaymentCategories"] });
    },
    onError: (error: any) => {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    },
  });

  // Get amount for a specific grade (falls back to default amount)
  const getAmountForGrade = (category: OtherPaymentCategory, gradeId: string): number => {
    const gradeAmount = category.grade_amounts?.find((ga) => ga.grade_id === gradeId);
    return gradeAmount ? gradeAmount.amount : category.amount;
  };

  // Check if a category applies to a specific grade
  // If no grade_amounts exist, it applies to all grades
  // If grade_amounts exist, it only applies to those specific grades
  const isCategoryApplicableToGrade = (category: OtherPaymentCategory, gradeId: string): boolean => {
    if (!category.grade_amounts || category.grade_amounts.length === 0) {
      return true; // Applies to all grades
    }
    return category.grade_amounts.some((ga) => ga.grade_id === gradeId);
  };

  return {
    categories,
    activeCategories,
    loading,
    createCategory,
    updateCategory,
    deleteCategory,
    upsertGradeAmounts,
    getAmountForGrade,
    isCategoryApplicableToGrade,
  };
}

export function useLearnerOtherPayments(learnerId?: string, academicYear?: string) {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data: learnerPayments = [], isLoading: loading } = useQuery({
    queryKey: ["learnerOtherPayments", learnerId, academicYear],
    queryFn: async () => {
      if (!learnerId) return [];
      let query = azureApi
        .from("learner_other_payments")
        .select(`*, category:other_payment_categories(*)`)
        .eq("learner_id", learnerId);
      
      if (academicYear) {
        query = query.eq("academic_year", academicYear);
      }
      
      const { data, error } = await query;
      if (error) throw error;
      return data as LearnerOtherPayment[];
    },
    enabled: !!learnerId,
  });

  const assignCategory = useMutation({
    mutationFn: async ({
      learnerId,
      categoryId,
      academicYear,
      customAmount,
    }: {
      learnerId: string;
      categoryId: string;
      academicYear: string;
      customAmount?: number;
    }) => {
      const { data, error } = await azureApi
        .from("learner_other_payments")
        .insert({
          learner_id: learnerId,
          category_id: categoryId,
          academic_year: academicYear,
          custom_amount: customAmount || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learnerOtherPayments"] });
    },
    onError: (error: any) => {
      if (!error.message.includes("duplicate")) {
        toast({ title: t("Error"), description: error.message, variant: "destructive" });
      }
    },
  });

  const removeCategory = useMutation({
    mutationFn: async ({
      learnerId,
      categoryId,
      academicYear,
    }: {
      learnerId: string;
      categoryId: string;
      academicYear: string;
    }) => {
      const { error } = await azureApi
        .from("learner_other_payments")
        .delete()
        .eq("learner_id", learnerId)
        .eq("category_id", categoryId)
        .eq("academic_year", academicYear);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["learnerOtherPayments"] });
    },
    onError: (error: any) => {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    },
  });

  // Calculate total other payments for a learner (for display purposes - per category amount)
  const totalOtherPayments = learnerPayments.reduce((sum, lp) => {
    if (!lp.category?.is_active) return sum;
    const amount = lp.custom_amount ?? lp.category?.amount ?? 0;
    return sum + Number(amount);
  }, 0);

  return {
    learnerPayments,
    loading,
    totalOtherPayments,
    assignCategory,
    removeCategory,
  };
}
