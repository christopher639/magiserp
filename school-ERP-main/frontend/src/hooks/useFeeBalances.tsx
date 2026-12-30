import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import type { Database } from "@/integrations/azure/types";
import { isSameBoardingStatus } from "@/lib/finance/boardingStatus";

type Term = Database["public"]["Enums"]["term"];

interface FeeBalanceParams {
  gradeId?: string;
  streamId?: string;
  academicYear: string;
  term: Term;
}

const fetchFeeBalancesData = async ({ gradeId, streamId, academicYear, term }: FeeBalanceParams) => {
  let learnerQuery = azureApi
    .from("learners")
    .select(`
      id,
      admission_number,
      first_name,
      last_name,
      current_grade_id,
      current_stream_id,
      boarding_status,
      current_grade:grades(name),
      current_stream:streams(name)
    `);

  if (gradeId) {
    learnerQuery = learnerQuery.eq("current_grade_id", gradeId);
  }
  if (streamId) {
    learnerQuery = learnerQuery.eq("current_stream_id", streamId);
  }

  const { data: learners, error: learnersError } = await learnerQuery;
  if (learnersError) throw learnersError;

  const balancesData = await Promise.all(
    (learners || []).map(async (learner) => {
      // First check if there's an invoice for this term/year
      const { data: invoice } = await azureApi
        .from("student_invoices")
        .select("id, total_amount, discount_amount, balance_due, amount_paid")
        .eq("learner_id", learner.id)
        .eq("grade_id", learner.current_grade_id)
        .eq("academic_year", academicYear)
        .eq("term", term)
        .neq("status", "cancelled")
        .maybeSingle();

      // If invoice exists, use its data (includes discount and other payments)
      if (invoice) {
        const totalFees = Number(invoice.total_amount) || 0;
        const discountAmount = Number(invoice.discount_amount) || 0;
        const amountPaid = Number(invoice.amount_paid) || 0;
        const balance = Number(invoice.balance_due) || 0;

        return {
          ...learner,
          totalFees,
          discountAmount,
          amountPaid,
          balance,
          status: balance <= 0 ? "paid" : amountPaid > 0 ? "partial" : "pending",
        };
      }

      // Fallback to fee structure + other payments if no invoice
      // Find fee structure matching learner's boarding status
      const { data: structure } = await azureApi
        .from("fee_structures")
        .select("id, amount, boarding_status")
        .eq("grade_id", learner.current_grade_id)
        .eq("academic_year", academicYear)
        .eq("term", term);
      
       // Find the best matching structure: exact boarding_status match first, then null (applies to all)
      let matchedStructure = null;
       const learnerBoardingStatus = (learner as any).boarding_status;
      if (structure && structure.length > 0) {
        // First try to find exact match for learner's boarding status
         matchedStructure = structure.find((s) => isSameBoardingStatus(s.boarding_status, learnerBoardingStatus));
        // Fallback to null (applies to all)
        if (!matchedStructure) {
          matchedStructure = structure.find(s => s.boarding_status === null);
        }
         // If still no match, keep null (don't silently use a different student type)
      }

      let totalFees = matchedStructure?.amount || 0;

      // Add other payment categories assigned to this learner
      const { data: otherPayments } = await azureApi
        .from("learner_other_payments")
        .select(`
          custom_amount,
          category:other_payment_categories(id, amount, is_per_term, is_active)
        `)
        .eq("learner_id", learner.id)
        .eq("academic_year", academicYear);

      // Fetch grade-specific amounts for categories
      const categoryIds = otherPayments?.map((lop) => lop.category?.id).filter(Boolean) || [];
      let gradeAmounts: Record<string, number> = {};
      
      if (categoryIds.length > 0 && learner.current_grade_id) {
        const { data: gradeAmountData } = await azureApi
          .from("other_payment_category_grades")
          .select("category_id, amount")
          .eq("grade_id", learner.current_grade_id)
          .in("category_id", categoryIds);
        
        if (gradeAmountData) {
          gradeAmounts = gradeAmountData.reduce((acc, ga) => {
            acc[ga.category_id] = ga.amount;
            return acc;
          }, {} as Record<string, number>);
        }
      }

      if (otherPayments) {
        otherPayments.forEach((lop) => {
          if (lop.category?.is_active) {
            // Per-term fees apply each term, annual fees only in term_1
            if (lop.category?.is_per_term || term === "term_1") {
              // Check for grade-specific amount first, then custom_amount, then default
              const gradeAmount = lop.category?.id ? gradeAmounts[lop.category.id] : undefined;
              const amount = gradeAmount ?? lop.custom_amount ?? lop.category?.amount ?? 0;
              totalFees += Number(amount);
            }
          }
        });
      }

      const { data: feePayments } = await azureApi
        .from("fee_payments")
        .select(`amount_paid, fee_structures!inner(grade_id, academic_year, term)`)
        .eq("learner_id", learner.id)
        .eq("fee_structures.grade_id", learner.current_grade_id)
        .eq("fee_structures.academic_year", academicYear)
        .eq("fee_structures.term", term);

      const amountPaid = feePayments?.reduce((sum, p) => sum + Number(p.amount_paid), 0) || 0;
      const balance = Math.max(0, totalFees - amountPaid);

      return {
        ...learner,
        totalFees,
        discountAmount: 0,
        amountPaid,
        balance,
        status: balance === 0 ? "paid" : amountPaid > 0 ? "partial" : "pending",
      };
    })
  );

  return balancesData;
};

export function useFeeBalances(params: FeeBalanceParams) {
  const { data: balances = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['feeBalances', params.gradeId, params.streamId, params.academicYear, params.term],
    queryFn: () => fetchFeeBalancesData(params),
    enabled: !!(params.academicYear && params.term),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  return { balances, loading, refetch };
}
