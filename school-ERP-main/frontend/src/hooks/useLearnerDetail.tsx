import { useQuery } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import type { Database } from "@/integrations/azure/types";
import { normalizeBoardingStatus, isSameBoardingStatus } from "@/lib/finance/boardingStatus";

type BoardingStatus = Database["public"]["Enums"]["boarding_status"];

const fetchLearnerDetail = async (learnerId: string) => {
  if (!learnerId) return null;

  // Fetch learner with all related data
  const { data: learnerData, error: learnerError } = await azureApi
    .from("learners")
    .select(`
      *,
      current_grade:grades(id, name, grade_level),
      current_stream:streams(id, name),
      parent:parents(*),
      house:houses(id, name, color),
      alumni(*, final_grade:grades(name), final_stream:streams(name))
    `)
    .eq("id", learnerId)
    .single();

  if (learnerError) throw learnerError;

  const [gradeResult, streamResult] = await Promise.all([
    learnerData.current_grade_id
      ? azureApi.from("grades").select("id, name, grade_level").eq("id", learnerData.current_grade_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    learnerData.current_stream_id
      ? azureApi.from("streams").select("id, name").eq("id", learnerData.current_stream_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);
  if (gradeResult.error) throw gradeResult.error;
  if (streamResult.error) throw streamResult.error;
  const learnerWithClassRelations = {
    ...learnerData,
    current_grade: gradeResult.data,
    current_stream: streamResult.data,
  };

  // Get current academic period (priority) or fallback to active year
  const { data: currentPeriod } = await azureApi
    .from("academic_periods")
    .select("term, academic_year")
    .eq("is_current", true)
    .maybeSingle();

  const { data: currentYear } = await azureApi
    .from("academic_years")
    .select("year")
    .eq("is_active", true)
    .maybeSingle();

  // Fetch promotion history
  const { data: promotionHistory } = await azureApi
    .from("promotion_history")
    .select(`
      *,
      from_grade:grades!promotion_history_from_grade_id_fkey(name),
      to_grade:grades!promotion_history_to_grade_id_fkey(name),
      from_stream:streams!promotion_history_from_stream_id_fkey(name),
      to_stream:streams!promotion_history_to_stream_id_fkey(name)
    `)
    .eq("learner_id", learnerId)
    .order("promotion_date", { ascending: false });

  // Fetch performance records
  const { data: performance } = await azureApi
    .from("performance_records")
    .select(`
      *,
      learning_area:learning_areas(name, code),
      academic_period:academic_periods(academic_year, term)
    `)
    .eq("learner_id", learnerId)
    .order("created_at", { ascending: false });

  // Get ALL invoices for this learner (cumulative across all terms) including discount info
  const { data: allInvoices } = await azureApi
    .from("student_invoices")
    .select("id, invoice_number, total_amount, amount_paid, balance_due, status, academic_year, term, discount_amount, discount_reason")
    .eq("learner_id", learnerId)
    .neq("status", "cancelled")
    .order("created_at", { ascending: true });

  // Get all fee transactions for this learner
  const { data: transactions } = await azureApi
    .from("fee_transactions")
    .select(`
      *,
      invoice:student_invoices(invoice_number, academic_year, term)
    `)
    .eq("learner_id", learnerId)
    .order("payment_date", { ascending: false });

  // Also get fee_payments records (legacy payment system)
  const { data: feePayments } = await azureApi
    .from("fee_payments")
    .select(`
      *,
      fee_structure:fee_structures(academic_year, term)
    `)
    .eq("learner_id", learnerId)
    .order("payment_date", { ascending: false });

  // Fetch fee structures for current year balance calculation - get ALL structures for the grade
  const currentAcademicYear = currentPeriod?.academic_year || currentYear?.year;
  // Normalize to avoid mismatches from legacy values / casing
  const learnerBoardingStatus = normalizeBoardingStatus(learnerData.boarding_status);

  // Fetch active learner discount to correctly calculate year-wide discounts
  const { data: activeDiscount } = await azureApi
    .from("learner_discounts")
    .select("discount_percentage, discount_reason, applies_to_term, applies_to_year")
    .eq("learner_id", learnerId)
    .eq("is_active", true)
    .maybeSingle();
  
  // Fetch all fee structures for the grade, then filter by boarding status
  const { data: allFeeStructures } = await azureApi
    .from("fee_structures")
    .select("*")
    .eq("academic_year", currentAcademicYear || "")
    .eq("grade_id", learnerData.current_grade_id || "");
  
  // Filter structures to match learner's boarding status
  // Priority: exact match > null (applies to all) > null (do NOT fall back to a different student type)
  const filterStructureByBoardingStatus = (structures: any[], term: string) => {
    const termStructures = (structures || []).filter((s) => s.term === term);

    // First: exact match (using normalization to be resilient)
    const exactMatch = termStructures.find((s) => isSameBoardingStatus(s.boarding_status, learnerBoardingStatus));
    if (exactMatch) return exactMatch;

    // Second: general structure
    const generalMatch = termStructures.find((s) => s.boarding_status === null);
    if (generalMatch) return generalMatch;

    // If neither exists, return null (better than silently using the other student type)
    return null;
  };

  const feeStructures = allFeeStructures || [];

  // Calculate cumulative totals including discounts
  const invoiceAccumulatedFees = allInvoices?.reduce((sum, inv) => sum + Number(inv.total_amount), 0) || 0;
  const invoiceDiscounts = allInvoices?.reduce((sum, inv) => sum + Number(inv.discount_amount || 0), 0) || 0;

  // Calculate total paid from BOTH fee_transactions and fee_payments
  const totalFromTransactions = transactions?.reduce((sum, t) => sum + Number(t.amount_paid), 0) || 0;
  const totalFromFeePayments = feePayments?.reduce((sum, p) => sum + Number(p.amount_paid), 0) || 0;
  const legacyTotalPaid = totalFromTransactions + totalFromFeePayments;

  // Single source of truth: the learner's running fee account (ledger)
  let totalAccumulatedFees = invoiceAccumulatedFees;
  let totalDiscounts = invoiceDiscounts;
  let totalPaid = legacyTotalPaid;
  let totalBalance = invoiceAccumulatedFees - invoiceDiscounts - legacyTotalPaid;

  try {
    const { data: ledger } = await (azureApi as any).rpc("get_learner_fee_summary", {
      _learner_id: learnerId,
    });
    const summary = Array.isArray(ledger) ? ledger[0] : ledger;
    if (summary) {
      totalAccumulatedFees = Number(summary.total_charged || 0);
      totalDiscounts = Number(summary.total_discounts || 0);
      totalPaid = Number(summary.total_paid || 0);
      totalBalance = Number(summary.balance || 0);
    }
  } catch {
    // fall back to the invoice-based figures above
  }


  // Get current term invoice
  const currentTermInvoice = allInvoices?.find(
    inv => inv.academic_year === currentAcademicYear && 
           inv.term === (currentPeriod?.term || "term_1")
  );

  // Calculate current term paid from actual transactions and payments
  const currentTermTransactions = transactions?.filter(
    t => t.invoice?.academic_year === currentAcademicYear &&
         t.invoice?.term === (currentPeriod?.term || "term_1")
  ) || [];

  const currentTermFeePayments = feePayments?.filter(
    p => p.fee_structure?.academic_year === currentAcademicYear &&
         p.fee_structure?.term === (currentPeriod?.term || "term_1")
  ) || [];

  const currentTermPaidFromTransactions = currentTermTransactions.reduce((sum, t) => sum + Number(t.amount_paid), 0);
  const currentTermPaidFromFeePayments = currentTermFeePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);
  const currentTermPaid = currentTermPaidFromTransactions + currentTermPaidFromFeePayments;

  // Current term fees: use invoice if available, otherwise calculate from fee structure matching boarding status

  // Calculate current year balance from fee structures (projected yearly fees)
  const terms: Array<"term_1" | "term_2" | "term_3"> = ["term_1", "term_2", "term_3"];
  const projectedYearlyFees = terms.reduce((total, term) => {
    const matchedStructure = filterStructureByBoardingStatus(feeStructures, term);
    return total + (matchedStructure?.amount || 0);
  }, 0);

  // Calculate current term fees based on boarding status using the helper function
  const currentTermMatchedStructure = filterStructureByBoardingStatus(feeStructures, currentPeriod?.term || "term_1");
  const currentTermStructureAmount = currentTermMatchedStructure?.amount || 0;

  // Determine discount scope: if applies_to_term is null → year-wide discount
  const discountPct = activeDiscount ? Number(activeDiscount.discount_percentage) : 0;
  const isYearDiscount = activeDiscount && !activeDiscount.applies_to_term;
  const isTermDiscount = activeDiscount && !!activeDiscount.applies_to_term;
  const discountAppliesToCurrentTerm = isTermDiscount 
    ? activeDiscount.applies_to_term === (currentPeriod?.term || "term_1") 
    : false;

  // Current term discount: if year-wide, apply % to term fee structure; if term-specific, only if it's THIS term
  const currentTermStructureDiscount = isYearDiscount
    ? Math.round(currentTermStructureAmount * (discountPct / 100) * 100) / 100
    : discountAppliesToCurrentTerm
      ? Math.round(currentTermStructureAmount * (discountPct / 100) * 100) / 100
      : Number(currentTermInvoice?.discount_amount || 0);

  // Prefer the calculated discount (based on fee structure) over what's stored on the invoice for accuracy
  const currentTermDiscount = currentTermStructureDiscount;

  // Current term fees: use structure base amount (not invoice which includes previous balance)
  const currentTermFees = currentTermInvoice 
    ? (Number(currentTermInvoice.total_amount) - Number(currentTermInvoice.discount_amount || 0))
    : currentTermStructureAmount - currentTermDiscount;

  const currentTermBalance = (currentTermStructureAmount || Number(currentTermInvoice?.total_amount) || 0)
    - currentTermDiscount 
    - currentTermPaid;

  // Current year discount: if year-wide, apply % to total projected yearly fees; else sum from invoices
  const currentYearDiscountFromInvoices = (allInvoices || [])
    .filter(inv => inv.academic_year === currentAcademicYear)
    .reduce((sum, inv) => sum + Number(inv.discount_amount || 0), 0);

  const currentYearDiscounts = isYearDiscount
    ? Math.round(projectedYearlyFees * (discountPct / 100) * 100) / 100
    : currentYearDiscountFromInvoices;

  const currentYearFees = projectedYearlyFees - currentYearDiscounts;

  // Get payments made in current year
  const currentYearTransactions = transactions?.filter(t => t.invoice?.academic_year === currentAcademicYear) || [];
  const currentYearFeePayments = feePayments?.filter(p => p.fee_structure?.academic_year === currentAcademicYear) || [];
  const currentYearPaid = currentYearTransactions.reduce((sum, t) => sum + Number(t.amount_paid), 0) +
                          currentYearFeePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);
  
  const currentYearBalance = Math.max(0, currentYearFees - currentYearPaid);

  return {
    ...learnerWithClassRelations,
    promotionHistory: promotionHistory || [],
    performance: performance || [],
    currentAcademicYear: currentPeriod?.academic_year || currentYear?.year || "Not Set",
    currentTerm: currentPeriod?.term || "Not Set",
    feeInfo: {
      // Cumulative totals
      totalAccumulatedFees,
      totalDiscounts,
      totalPaid,
      totalBalance,
      // Current term (fees shown net of discount for display; discount shown separately)
      currentTermFees: currentTermStructureAmount - currentTermDiscount,
      currentTermDiscount,
      currentTermPaid,
      currentTermBalance,
      // Current year (fees shown net of discount for display; discount shown separately)
      currentYearFees,
      currentYearDiscounts,
      currentYearPaid,
      currentYearBalance,
      // Active discount info for label
      activeDiscount: activeDiscount ? {
        percentage: discountPct,
        reason: activeDiscount.discount_reason,
        isYearWide: isYearDiscount,
        appliesToTerm: activeDiscount.applies_to_term,
      } : null,
      // Details
      allInvoices: allInvoices || [],
      transactions: transactions || [],
      feePayments: feePayments || [],
      // Discount details for display
      discountDetails: allInvoices?.filter(inv => Number(inv.discount_amount || 0) > 0).map(inv => ({
        amount: Number(inv.discount_amount),
        reason: inv.discount_reason,
        term: inv.term,
        year: inv.academic_year,
      })) || [],
    },
  };
};

export function useLearnerDetail(learnerId: string) {
  const { data, isLoading, refetch, isFetching } = useQuery({
    queryKey: ['learnerDetail', learnerId],
    queryFn: () => fetchLearnerDetail(learnerId),
    enabled: !!learnerId,
    staleTime: 0, // Always refetch to show accurate discount calculations
    gcTime: 5 * 60 * 1000,
  });

  return {
    learner: data || null,
    loading: isLoading && !data, // Only show loading if no cached data exists
    isFetching, // True when refetching in background
    refetch,
  };
}

// Prefetch function to load data before navigation
export async function prefetchLearnerDetail(learnerId: string, queryClient: any) {
  return queryClient.prefetchQuery({
    queryKey: ['learnerDetail', learnerId],
    queryFn: () => fetchLearnerDetail(learnerId),
    staleTime: 5 * 60 * 1000,
  });
}
