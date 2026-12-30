import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";

export interface FinanceOverviewSummary {
  openingBalance: number;
  totalCharged: number;
  totalPaid: number;
  totalDiscounts: number;
  totalWrittenOff: number;
  closingBalance: number;
  learnerCount: number;
  collectionRate: number;
}

export interface FinanceRecentPayment {
  id: string;
  date: string;
  amount: number;
  description: string | null;
  admissionNumber: string | null;
  learnerName: string;
  gradeName: string | null;
}

const toDateString = (d?: Date) => (d ? d.toISOString().split("T")[0] : null);

const emptySummary: FinanceOverviewSummary = {
  openingBalance: 0,
  totalCharged: 0,
  totalPaid: 0,
  totalDiscounts: 0,
  totalWrittenOff: 0,
  closingBalance: 0,
  learnerCount: 0,
  collectionRate: 0,
};

/**
 * Single source of truth for the admin Finance overview.
 * Everything is read from the learner fee ledger (the same account the
 * statement, learner profile and learner portal use), so the figures here
 * can never disagree with those pages.
 */
export function useFinanceOverview(startDate?: Date, endDate?: Date) {
  const start = toDateString(startDate);
  const end = toDateString(endDate);

  const query = useQuery({
    queryKey: ["financeOverview", start, end],
    placeholderData: keepPreviousData,
    staleTime: 2 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      let paymentsQuery = (azureApi as any)
        .from("fee_ledger_entries")
        .select(
          `id, amount, entry_date, description,
           learner:learners!inner(admission_number, first_name, last_name, status, current_grade:grades(name))`
        )
        .eq("entry_type", "payment")
        .eq("learner.status", "active")
        .order("entry_date", { ascending: false })
        .limit(500);

      if (start) paymentsQuery = paymentsQuery.gte("entry_date", start);
      if (end) paymentsQuery = paymentsQuery.lte("entry_date", end);

      const [summaryRes, paymentsRes] = await Promise.all([
        (azureApi as any).rpc("get_school_fee_summary", {
          p_academic_year: null,
          p_term: null,
          p_grade_id: null,
          p_start: start,
          p_end: end,
          p_active_only: true,
        }),
        paymentsQuery,
      ]);

      if (summaryRes.error) throw summaryRes.error;
      if (paymentsRes.error) throw paymentsRes.error;

      const row = Array.isArray(summaryRes.data) ? summaryRes.data[0] : summaryRes.data;

      const totalCharged = Number(row?.total_charged || 0);
      const totalPaid = Number(row?.total_paid || 0);
      const totalDiscounts = Number(row?.total_discounts || 0);
      const totalWrittenOff = Number(row?.total_written_off || 0);
      const netBillable = Math.max(0, totalCharged - totalDiscounts - totalWrittenOff);

      const summary: FinanceOverviewSummary = {
        openingBalance: Number(row?.opening_balance || 0),
        totalCharged,
        totalPaid,
        totalDiscounts,
        totalWrittenOff,
        closingBalance: Number(row?.closing_balance || 0),
        learnerCount: Number(row?.learner_count || 0),
        collectionRate: netBillable > 0 ? (totalPaid / netBillable) * 100 : 0,
      };

      const entries = (paymentsRes.data || []) as any[];

      const trendMap = new Map<string, number>();
      entries.forEach((e) => {
        const amount = Math.abs(Number(e.amount || 0));
        trendMap.set(e.entry_date, (trendMap.get(e.entry_date) || 0) + amount);
      });

      const trend = Array.from(trendMap.entries())
        .map(([date, amount]) => ({ date, amount }))
        .sort((a, b) => a.date.localeCompare(b.date));

      const recentPayments: FinanceRecentPayment[] = entries.slice(0, 8).map((e) => ({
        id: e.id,
        date: e.entry_date,
        amount: Math.abs(Number(e.amount || 0)),
        description: e.description ?? null,
        admissionNumber: e.learner?.admission_number ?? null,
        learnerName: `${e.learner?.first_name ?? ""} ${e.learner?.last_name ?? ""}`.trim(),
        gradeName: e.learner?.current_grade?.name ?? null,
      }));

      return { summary, trend, recentPayments };
    },
  });

  return {
    summary: query.data?.summary ?? emptySummary,
    trend: query.data?.trend ?? [],
    recentPayments: query.data?.recentPayments ?? [],
    loading: query.isPending,
    refetch: query.refetch,
  };
}
