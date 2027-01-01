import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";

interface DashboardStats {
  totalLearners: number;
  inactiveLearners: number;
  totalAlumni: number;
  totalTeachers: number;
  activeStreams: number;
  activeGrades: number;
  feeCollection: number;
  totalDiscountGiven: number;
  pendingAdmissions: number;
  uncollectedBalance: number;
  currentTermBalance: number;
  currentYearBalance: number;
  currentTerm: string;
  currentYear: string;
}

// Resolve a batch of Azure queries without letting a single failure blank the dashboard
const settleAll = async (queries: any[]): Promise<any[]> => {
  const results = await Promise.allSettled(queries);
  return results.map((result, index) => {
    if (result.status === "rejected") {
      console.error(`[dashboard] query ${index} failed:`, result.reason);
      return { data: null, count: 0, error: result.reason };
    }
    const value: any = result.value;
    if (value?.error) {
      console.error(`[dashboard] query ${index} error:`, value.error.message);
    }
    return { data: value?.data ?? null, count: value?.count ?? 0, error: value?.error ?? null };
  });
};

export const fetchDashboardStats = async (startDate?: Date, endDate?: Date) => {
  try {
  // Get current academic period + active year in parallel
  const [{ data: currentPeriodData }, { data: activeYearData }] = await settleAll([
    azureApi.from("academic_periods").select("*").eq("is_current", true).maybeSingle(),
    azureApi.from("academic_years").select("*").eq("is_active", true).maybeSingle(),
  ]);


  const currentYear = currentPeriodData?.academic_year || activeYearData?.year || new Date().getFullYear().toString();
  const currentTerm = currentPeriodData?.term || "Term 1";

  // Build the date-filtered fee collection queries
  let feePaymentsQuery = azureApi.from("fee_payments").select("amount_paid");
  if (startDate) {
    feePaymentsQuery = feePaymentsQuery.gte("payment_date", startDate.toISOString().split('T')[0]);
  }
  if (endDate) {
    feePaymentsQuery = feePaymentsQuery.lte("payment_date", endDate.toISOString().split('T')[0]);
  }

  let feeTransactionsQuery = azureApi.from("fee_transactions").select("amount_paid");
  if (startDate) {
    feeTransactionsQuery = feeTransactionsQuery.gte("payment_date", startDate.toISOString().split('T')[0]);
  }
  if (endDate) {
    feeTransactionsQuery = feeTransactionsQuery.lte("payment_date", endDate.toISOString().split('T')[0]);
  }

  // Payments recorded straight onto a learner's fee account
  let ledgerPaymentsQuery = (azureApi as any)
    .from("fee_ledger_entries")
    .select("amount")
    .eq("entry_type", "payment")
    .eq("source", "manual");
  if (startDate) {
    ledgerPaymentsQuery = ledgerPaymentsQuery.gte("entry_date", startDate.toISOString().split('T')[0]);
  }
  if (endDate) {
    ledgerPaymentsQuery = ledgerPaymentsQuery.lte("entry_date", endDate.toISOString().split('T')[0]);
  }

  // Fire every remaining dashboard query at once instead of sequentially
  const [
    { count: learnersCount },
    { count: teachersCount },
    { count: alumniCount },
    { count: streamsCount },
    { count: gradesCount },
    { data: feePaymentsData },
    { data: feeTransactionsData },
    { data: allInvoices },
    { data: activeLearners },
    { data: currentYearStructures },
    { data: learnerOtherPayments },
    { data: activeLearnerDiscounts },
    { data: currentYearPayments },
    { data: currentYearTransactions },
    { data: gradesData },
    { data: allTransactions },
    { data: allFeePayments },
    { data: admissionsData },
    { data: learnerCounts },
    { data: housesData },
    { data: learnerHouseCounts },
    { data: departmentsData },
    { data: teacherDeptCounts },
    { data: paymentsHistoryData },
    { count: inactiveLearnersCount },
    { data: ledgerPaymentsData },
  ] = await settleAll([
    azureApi.from("learners").select("*", { count: "exact", head: true }).eq("status", "active"),
    azureApi.from("teachers").select("*", { count: "exact", head: true }),
    azureApi.from("alumni").select("*", { count: "exact", head: true }),
    azureApi.from("streams").select("*", { count: "exact", head: true }),
    azureApi.from("grades").select("*", { count: "exact", head: true }),
    feePaymentsQuery,
    feeTransactionsQuery,
    azureApi
      .from("student_invoices")
      .select(`
        id,
        learner_id,
        grade_id,
        academic_year,
        term,
        total_amount,
        discount_amount,
        balance_due,
        status,
        invoice_line_items(item_name, amount),
        learner:learners!inner(status)
      `)
      .neq("status", "cancelled")
      .eq("learner.status", "active")
      .limit(20000),
    azureApi.from("learners").select("id, current_grade_id, boarding_status").eq("status", "active").limit(20000),
    azureApi.from("fee_structures").select("id, grade_id, term, amount, boarding_status").eq("academic_year", currentYear),
    azureApi
      .from("learner_other_payments")
      .select(`
        learner_id,
        custom_amount,
        category:other_payment_categories(amount, is_per_term, is_active)
      `)
      .eq("academic_year", currentYear)
      .limit(20000),
    azureApi.from("learner_discounts").select("learner_id, discount_percentage, applies_to_year, applies_to_term").eq("is_active", true),
    azureApi.from("fee_payments").select("amount_paid, fee_structures!inner(academic_year)").eq("fee_structures.academic_year", currentYear).limit(20000),
    azureApi.from("fee_transactions").select("amount_paid, invoice:student_invoices!inner(academic_year)").eq("invoice.academic_year", currentYear).limit(20000),
    azureApi.from("grades").select("id, name"),
    azureApi.from("fee_transactions").select("learner_id, amount_paid").limit(20000),
    azureApi.from("fee_payments").select("learner_id, amount_paid").limit(20000),
    azureApi
      .from("learners")
      .select(`
        admission_number,
        first_name,
        last_name,
        enrollment_date,
        current_grade:grades(name),
        current_stream:streams(name)
      `)
      .order("enrollment_date", { ascending: false })
      .limit(5),
    azureApi.from("learners").select("current_grade_id, boarding_status, current_stream:streams(name)").eq("status", "active").limit(20000),
    azureApi.from("houses").select("id, name, color"),
    azureApi.from("learners").select("house_id, boarding_status").eq("status", "active").limit(20000),
    azureApi.from("departments").select("id, name"),
    azureApi.from("teachers").select("department_id").not("department_id", "is", null),
    azureApi
      .from("fee_payments")
      .select(`
        id,
        receipt_number,
        amount_paid,
        payment_date,
        payment_method,
        status,
        created_at,
        learner:learners(
          admission_number,
          first_name,
          last_name
        )
      `)
      .order("created_at", { ascending: false })
      .limit(5),
    azureApi.from("learners").select("*", { count: "exact", head: true }).eq("status", "inactive"),
    ledgerPaymentsQuery,
  ]);

  // Combine both payment sources
  const totalFromPayments = feePaymentsData?.reduce(
    (sum, payment) => sum + Number(payment.amount_paid),
    0
  ) || 0;

  const totalFromTransactions = feeTransactionsData?.reduce(
    (sum, transaction) => sum + Number(transaction.amount_paid),
    0
  ) || 0;

  const totalFromLedger = (ledgerPaymentsData as any[] | null)?.reduce(
    (sum: number, e: any) => sum + Math.abs(Number(e.amount || 0)),
    0
  ) || 0;

  const totalCollection = totalFromPayments + totalFromTransactions + totalFromLedger;

  // Helper: portion of invoice that is "Previous Balance Carried Forward"
  const carriedForwardOf = (inv: any) => {
    const items = inv.invoice_line_items || [];
    return items
      .filter((it: any) => /previous balance carried forward/i.test(it.item_name || ""))
      .reduce((s: number, it: any) => s + Number(it.amount || 0), 0);
  };

  // Total outstanding = sum of balance_due MINUS carried-forward portions
  // (prior-term invoices still contribute their own balance_due, so subtracting
  // the carried-forward amount on later invoices avoids double-counting).
  let uncollectedBalance = allInvoices?.reduce(
    (sum, inv: any) => sum + Math.max(0, Number(inv.balance_due || 0) - carriedForwardOf(inv)),
    0
  ) || 0;

  // Preferred source of truth: the learner fee accounts (ledger), active learners only
  try {
    const { data: ledgerBalances } = await (azureApi as any).rpc("get_learner_balances");
    if (Array.isArray(ledgerBalances) && ledgerBalances.length > 0) {
      uncollectedBalance = ledgerBalances
        .filter((r: any) => r.status === "active")
        .reduce((sum: number, r: any) => sum + Math.max(0, Number(r.balance || 0)), 0);
    }
  } catch {
    // keep the invoice-based figure
  }


  // Current Term Balance = balance_due for current term invoices, minus carried-forward portion
  const currentTermInvoices = allInvoices?.filter(
    inv => inv.academic_year === currentYear && inv.term === currentTerm
  ) || [];
  const currentTermBalance = currentTermInvoices.reduce(
    (sum, inv: any) => sum + Math.max(0, Number(inv.balance_due || 0) - carriedForwardOf(inv)),
    0
  );

  // ========== CURRENT YEAR BALANCE CALCULATION ==========
  // This needs to account for ALL terms in the year, including future terms without invoices
  // Calculate expected fees from fee structures for all terms in current year

  // Get all active learners with their boarding status and grade
  // Get all fee structures for current year
  // Get all learner other payments for current year with category info
  const learnerDiscountMap = new Map<string, any>(
    ((activeLearnerDiscounts || []) as any[]).map((d: any) => [d.learner_id, d] as [string, any]),
  );

  // Calculate total expected fees for current year (all 3 terms)
  let totalExpectedCurrentYear = 0;
  let totalProjectedDiscountCurrentYear = 0;
  activeLearners?.forEach(learner => {
    const learnerStructures = currentYearStructures?.filter(fs => 
      fs.grade_id === learner.current_grade_id
    ) || [];

    // Get unique terms
    const terms = ["term_1", "term_2", "term_3"];
    const termAmountMap: Record<string, number> = {};
    terms.forEach(term => {
      const termStructures = learnerStructures.filter(fs => fs.term === term);
      if (termStructures.length > 0) {
        // Find matching structure: exact boarding_status match first, then null
        let matchedStructure = termStructures.find(fs => fs.boarding_status === learner.boarding_status);
        if (!matchedStructure) {
          matchedStructure = termStructures.find(fs => fs.boarding_status === null);
        }
        if (!matchedStructure) {
          matchedStructure = termStructures[0];
        }
        if (matchedStructure) {
          const amount = Number(matchedStructure.amount);
          totalExpectedCurrentYear += amount;
          termAmountMap[term] = amount;
        }
      }
    });

    // Add other payments for this learner
    const learnerPayments = learnerOtherPayments?.filter(lop => lop.learner_id === learner.id) || [];
    learnerPayments.forEach(lop => {
      if (lop.category?.is_active) {
        const amount = lop.custom_amount ?? lop.category?.amount ?? 0;
        // Per-term fees apply 3 times, annual fees only once
        const multiplier = lop.category?.is_per_term ? 3 : 1;
        totalExpectedCurrentYear += Number(amount) * multiplier;
      }
    });

    // Apply active individual discount projections for current year
    const learnerDiscount = learnerDiscountMap.get(learner.id);
    if (learnerDiscount) {
      const yearMatch =
        !learnerDiscount.applies_to_year || learnerDiscount.applies_to_year === currentYear;
      if (yearMatch) {
        const pct = Number(learnerDiscount.discount_percentage || 0) / 100;
        if (pct > 0) {
          if (learnerDiscount.applies_to_term) {
            const termAmount = Number(termAmountMap[learnerDiscount.applies_to_term] || 0);
            totalProjectedDiscountCurrentYear += termAmount * pct;
          } else {
            const learnerStructuredAmount = Object.values(termAmountMap).reduce(
              (sum, amount) => sum + Number(amount || 0),
              0,
            );
            totalProjectedDiscountCurrentYear += learnerStructuredAmount * pct;
          }
        }
      }
    }
  });

  // Calculate total paid for current year from all payment sources
  const paidFromPayments = currentYearPayments?.reduce(
    (sum, p) => sum + Number(p.amount_paid), 0
  ) || 0;
  
  const paidFromTransactions = currentYearTransactions?.reduce(
    (sum, t) => sum + Number(t.amount_paid), 0
  ) || 0;

  const totalPaidCurrentYear = paidFromPayments + paidFromTransactions;

  // Current Year Balance = Expected fees - projected discounts - paid
  const currentYearBalance = Math.max(
    0,
    totalExpectedCurrentYear - totalProjectedDiscountCurrentYear - totalPaidCurrentYear,
  );

  // ========== BALANCE BY GRADE CALCULATION ==========
  const paymentsByLearner = new Map<string, number>();
  
  allTransactions?.forEach(t => {
    const current = paymentsByLearner.get(t.learner_id) || 0;
    paymentsByLearner.set(t.learner_id, current + Number(t.amount_paid));
  });
  
  allFeePayments?.forEach(p => {
    const current = paymentsByLearner.get(p.learner_id) || 0;
    paymentsByLearner.set(p.learner_id, current + Number(p.amount_paid));
  });

  const gradeBalanceMap = new Map<string, { name: string; expected: number; paid: number }>();

  gradesData?.forEach(grade => {
    gradeBalanceMap.set(grade.id, { name: grade.name, expected: 0, paid: 0 });
  });

  allInvoices?.forEach(inv => {
    const gradeId = inv.grade_id;
    const invoiceAmount = Number(inv.total_amount) - Number(inv.discount_amount || 0);
    
    const existing = gradeBalanceMap.get(gradeId);
    if (existing) {
      existing.expected += invoiceAmount;
    }
  });

  const invoicesByLearner = new Map<string, Array<{ grade_id: string; amount: number }>>();
  
  allInvoices?.forEach(inv => {
    const learnerInvoices = invoicesByLearner.get(inv.learner_id) || [];
    learnerInvoices.push({
      grade_id: inv.grade_id,
      amount: Number(inv.total_amount) - Number(inv.discount_amount || 0)
    });
    invoicesByLearner.set(inv.learner_id, learnerInvoices);
  });

  invoicesByLearner.forEach((invoices, learnerId) => {
    const totalLearnerPayments = paymentsByLearner.get(learnerId) || 0;
    const totalLearnerInvoices = invoices.reduce((sum, inv) => sum + inv.amount, 0);
    
    if (totalLearnerInvoices > 0 && totalLearnerPayments > 0) {
      invoices.forEach(inv => {
        const proportion = inv.amount / totalLearnerInvoices;
        const attributedPayment = Math.min(totalLearnerPayments * proportion, inv.amount);
        
        const gradeData = gradeBalanceMap.get(inv.grade_id);
        if (gradeData) {
          gradeData.paid += attributedPayment;
        }
      });
    }
  });

  const balanceByGradeData: any[] = [];
  gradeBalanceMap.forEach((gradeData) => {
    const balance = gradeData.expected - gradeData.paid;
    if (balance > 0) {
      balanceByGradeData.push({
        name: gradeData.name,
        balance: balance
      });
    }
  });

  balanceByGradeData.sort((a, b) => b.balance - a.balance);

  // Get recent admissions
  // Get learner counts per grade for distribution with boarding status breakdown
  type StreamCount = {
    total: number;
    boarders: number;
    dayScholars: number;
  };

  type GradeCount = {
    total: number;
    boarders: number;
    dayScholars: number;
    streams: Map<string, StreamCount>;
  };

  const gradeMap = new Map<string, GradeCount>();

  learnerCounts?.forEach(learner => {
    const gradeId = learner.current_grade_id;
    if (!gradeId) return;

    const gradeEntry = gradeMap.get(gradeId) || {
      total: 0,
      boarders: 0,
      dayScholars: 0,
      streams: new Map<string, StreamCount>(),
    };

    gradeEntry.total += 1;

    const normalizedStatus = String(learner.boarding_status || "").toLowerCase();
    const isBoarder = normalizedStatus === "boarder" || normalizedStatus === "boarding";
    if (isBoarder) {
      gradeEntry.boarders += 1;
    } else {
      gradeEntry.dayScholars += 1;
    }

    const streamName =
      learner.current_stream?.name?.trim() ||
      "Ungrouped Stream";

    const streamEntry = gradeEntry.streams.get(streamName) || {
      total: 0,
      boarders: 0,
      dayScholars: 0,
    };

    streamEntry.total += 1;
    if (isBoarder) {
      streamEntry.boarders += 1;
    } else {
      streamEntry.dayScholars += 1;
    }

    gradeEntry.streams.set(streamName, streamEntry);
    gradeMap.set(gradeId, gradeEntry);
  });

  const distribution = (gradesData || []).map((grade: any) => {
    const gradeCounts = gradeMap.get(grade.id) || {
      total: 0,
      boarders: 0,
      dayScholars: 0,
      streams: new Map<string, StreamCount>(),
    };

    const streams = Array.from(gradeCounts.streams.entries())
      .map(([name, stream]) => ({
        name,
        total: stream.total,
        boarders: stream.boarders,
        dayScholars: stream.dayScholars,
      }))
      .filter((stream) => stream.total > 0)
      .sort((a, b) => b.total - a.total);

    return {
      grade: grade.name,
      learners: gradeCounts.total,
      boarders: gradeCounts.boarders,
      dayScholars: gradeCounts.dayScholars,
      streams,
    };
  }).filter((g) => g.learners > 0);

  // Get house distribution
  // Count boarders by assigned house, retaining those without a valid house as a slice.
  const houseCountMap = new Map<string, number>();
  const knownHouseIds = new Set((housesData || []).map((house: any) => house.id));
  let unassignedBoarders = 0;
  learnerHouseCounts?.forEach(learner => {
    const boardingStatus = String(learner.boarding_status || "").toLowerCase();
    const isBoarder = boardingStatus === "boarder" || boardingStatus === "boarding";
    if (!isBoarder) return;

    if (learner.house_id && knownHouseIds.has(learner.house_id)) {
      houseCountMap.set(
        learner.house_id,
        (houseCountMap.get(learner.house_id) || 0) + 1
      );
    } else {
      unassignedBoarders += 1;
    }
  });

  const houseDistributionData = (housesData || []).map((house: any) => ({
    name: house.name,
    learners: houseCountMap.get(house.id) || 0,
    color: house.color,
  })).filter(h => h.learners > 0);

  if (unassignedBoarders > 0) {
    houseDistributionData.push({
      name: "Unassigned",
      learners: unassignedBoarders,
      color: "#94a3b8", // Neutral slate color
    });
  }

  // Get department distribution for teachers
  const deptCountMap = new Map<string, number>();
  teacherDeptCounts?.forEach(teacher => {
    if (teacher.department_id) {
      deptCountMap.set(
        teacher.department_id,
        (deptCountMap.get(teacher.department_id) || 0) + 1
      );
    }
  });

  const departmentDistributionData = (departmentsData || []).map((dept: any) => ({
    name: dept.name,
    teachers: deptCountMap.get(dept.id) || 0,
  })).filter(d => d.teachers > 0);

  // Get recent payments
  return {
    stats: {
      totalLearners: learnersCount || 0,
      inactiveLearners: inactiveLearnersCount || 0,
      totalAlumni: alumniCount || 0,
      totalTeachers: teachersCount || 0,
      activeStreams: streamsCount || 0,
      activeGrades: gradesCount || 0,
      feeCollection: totalCollection,
      totalDiscountGiven: totalProjectedDiscountCurrentYear,
      pendingAdmissions: 0,
      uncollectedBalance,
      currentTermBalance,
      currentYearBalance,
      currentTerm,
      currentYear,
    } as DashboardStats,
    recentAdmissions: admissionsData || [],
    gradeDistribution: distribution,
    houseDistribution: houseDistributionData,
    departmentDistribution: departmentDistributionData,
    recentPayments: paymentsHistoryData || [],
    balanceByGrade: balanceByGradeData,
  };
  } catch (error) {
    console.error("[dashboard] failed to load dashboard stats:", error);
    return {
      stats: {
        totalLearners: 0,
        inactiveLearners: 0,
        totalAlumni: 0,
        totalTeachers: 0,
        activeStreams: 0,
        activeGrades: 0,
        feeCollection: 0,
        totalDiscountGiven: 0,
        pendingAdmissions: 0,
        uncollectedBalance: 0,
        currentTermBalance: 0,
        currentYearBalance: 0,
        currentTerm: "Term 1",
        currentYear: new Date().getFullYear().toString(),
      },
      recentAdmissions: [],
      gradeDistribution: [],
      houseDistribution: [],
      departmentDistribution: [],
      recentPayments: [],
      balanceByGrade: [],
    };
  }
};

export function useDashboardStats(startDate?: Date, endDate?: Date) {
  const queryKey = ['dashboardStats', startDate?.toISOString(), endDate?.toISOString()];
  
  const { data, isLoading, isFetching, refetch } = useQuery({
    queryKey,
    queryFn: () => fetchDashboardStats(startDate, endDate),
    staleTime: 5 * 60 * 1000, // Data stays fresh for 5 minutes
    gcTime: 60 * 60 * 1000, // Cache persists for 1 hour
    retry: 2,
    retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 4000),
    // Keep showing the previous dashboard while a new fetch resolves
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
  });

  return {
    stats: data?.stats || {
      totalLearners: 0,
      inactiveLearners: 0,
      totalAlumni: 0,
      totalTeachers: 0,
      activeStreams: 0,
      activeGrades: 0,
      feeCollection: 0,
      totalDiscountGiven: 0,
      pendingAdmissions: 0,
      uncollectedBalance: 0,
      currentTermBalance: 0,
      currentYearBalance: 0,
      currentTerm: "Term 1",
      currentYear: new Date().getFullYear().toString(),
    },
    recentAdmissions: data?.recentAdmissions || [],
    gradeDistribution: data?.gradeDistribution || [],
    houseDistribution: data?.houseDistribution || [],
    departmentDistribution: data?.departmentDistribution || [],
    recentPayments: data?.recentPayments || [],
    balanceByGrade: data?.balanceByGrade || [],
    loading: isLoading || (isFetching && !data),
    refreshing: isFetching && !!data,
    fetchStats: refetch,
  };
}
