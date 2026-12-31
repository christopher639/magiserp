import { useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export function useFeeStats(startDate?: Date, endDate?: Date) {
  const { t } = useLanguage();
  const [stats, setStats] = useState({
    totalCollected: 0,
    outstanding: 0,
    collectionRate: 0,
  });
  const [trendData, setTrendData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchStats();
  }, [startDate, endDate]);

  const fetchStats = async () => {
    try {
      setLoading(true);

      // Build query with date filters - Get fee_payments
      let feePaymentsQuery = azureApi
        .from("fee_payments")
        .select("amount_paid, payment_date");

      if (startDate) {
        feePaymentsQuery = feePaymentsQuery.gte("payment_date", startDate.toISOString().split('T')[0]);
      }
      if (endDate) {
        feePaymentsQuery = feePaymentsQuery.lte("payment_date", endDate.toISOString().split('T')[0]);
      }

      const { data: feePayments } = await feePaymentsQuery;

      // Get fee_transactions
      let feeTransactionsQuery = azureApi
        .from("fee_transactions")
        .select("amount_paid, payment_date");

      if (startDate) {
        feeTransactionsQuery = feeTransactionsQuery.gte("payment_date", startDate.toISOString().split('T')[0]);
      }
      if (endDate) {
        feeTransactionsQuery = feeTransactionsQuery.lte("payment_date", endDate.toISOString().split('T')[0]);
      }

      const { data: feeTransactions } = await feeTransactionsQuery;

      // Payments recorded directly on a learner's fee account (manual ledger entries)
      let ledgerPaymentsQuery = (azureApi as any)
        .from("fee_ledger_entries")
        .select("amount, entry_date")
        .eq("entry_type", "payment")
        .eq("source", "manual");

      if (startDate) {
        ledgerPaymentsQuery = ledgerPaymentsQuery.gte("entry_date", startDate.toISOString().split('T')[0]);
      }
      if (endDate) {
        ledgerPaymentsQuery = ledgerPaymentsQuery.lte("entry_date", endDate.toISOString().split('T')[0]);
      }

      const { data: ledgerPayments } = await ledgerPaymentsQuery;

      const totalFromLedger = (ledgerPayments || []).reduce(
        (sum: number, e: any) => sum + Math.abs(Number(e.amount || 0)),
        0
      );

      // Combine both payment sources
      const totalFromPayments = feePayments?.reduce(
        (sum, payment) => sum + Number(payment.amount_paid),
        0
      ) || 0;

      const totalFromTransactions = feeTransactions?.reduce(
        (sum, transaction) => sum + Number(transaction.amount_paid),
        0
      ) || 0;

      const totalCollected = totalFromPayments + totalFromTransactions + totalFromLedger;

      // Calculate trend data grouped by date - combine both sources
      const trendMap = new Map<string, number>();
      feePayments?.forEach(payment => {
        const date = payment.payment_date;
        trendMap.set(date, (trendMap.get(date) || 0) + Number(payment.amount_paid));
      });
      feeTransactions?.forEach(transaction => {
        const date = transaction.payment_date;
        trendMap.set(date, (trendMap.get(date) || 0) + Number(transaction.amount_paid));
      });
      (ledgerPayments || []).forEach((e: any) => {
        const date = e.entry_date;
        trendMap.set(date, (trendMap.get(date) || 0) + Math.abs(Number(e.amount || 0)));
      });

      const trend = Array.from(trendMap.entries())
        .map(([date, amount]) => ({ date, amount }))
        .sort((a, b) => a.date.localeCompare(b.date));

      // Calculate outstanding from actual invoice data (most accurate approach)
      // This includes all outstanding balances: current term, previous terms, and alumni
      const { data: invoicesData } = await azureApi
        .from("student_invoices")
        .select("total_amount, amount_paid, balance_due, discount_amount, learner:learners!inner(status)")
        .neq("status", "cancelled")
        .eq("learner.status", "active");

      const totalInvoiced = invoicesData?.reduce(
        (sum, inv) => sum + Number(inv.total_amount),
        0
      ) || 0;

      const totalDiscounts = invoicesData?.reduce(
        (sum, inv) => sum + Number(inv.discount_amount || 0),
        0
      ) || 0;

      // Outstanding is the sum of all unpaid invoice balances
      const outstanding = invoicesData?.reduce(
        (sum, inv) => sum + Number(inv.balance_due),
        0
      ) || 0;

      // Total expected is total invoiced minus discounts
      const totalExpected = totalInvoiced - totalDiscounts;
      const collectionRate = totalExpected > 0 ? (totalCollected / totalExpected) * 100 : 0;

      setStats({
        totalCollected,
        outstanding: Math.max(0, outstanding),
        collectionRate,
      });
      setTrendData(trend);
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

  return { stats, trendData, loading, fetchStats };
}
