import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export type LedgerEntryType =
  | "charge"
  | "payment"
  | "discount"
  | "write_off"
  | "opening_balance"
  | "carry_forward"
  | "reversal";

export interface LedgerRow {
  id: string;
  entry_date: string;
  entry_type: LedgerEntryType;
  description: string;
  reason: string | null;
  academic_year: string | null;
  term: string | null;
  grade_name: string | null;
  charge: number;
  credit: number;
  running_balance: number;
  source: string | null;
  source_id: string | null;
  created_by_name: string | null;
  edited_by_name: string | null;
}

export interface LedgerSummary {
  total_charged: number;
  total_paid: number;
  total_discounts: number;
  total_written_off: number;
  balance: number;
  last_payment_date: string | null;
}

const EMPTY_SUMMARY: LedgerSummary = {
  total_charged: 0,
  total_paid: 0,
  total_discounts: 0,
  total_written_off: 0,
  balance: 0,
  last_payment_date: null,
};

const num = (v: any) => Number(v || 0);

export function useLearnerLedger(learnerId?: string) {
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { data, isLoading, refetch } = useQuery({
    queryKey: ["learnerLedger", learnerId],
    enabled: !!learnerId,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const client = azureApi as any;
      const { data: authData } = await azureApi.auth.getUser();
      const [summaryRes, statementRes, sourceRes, transactionRes, paymentRes] = await Promise.all([
        client.rpc("get_learner_fee_summary", { _learner_id: learnerId }),
        client.rpc("get_learner_statement", { _learner_id: learnerId }),
        client.from("fee_ledger_entries").select("id, source, source_id, created_by, edited_by").eq("learner_id", learnerId),
        client.from("fee_transactions").select("id, recorded_by").eq("learner_id", learnerId),
        client.from("fee_payments").select("id, created_by, edited_by, notes").eq("learner_id", learnerId),
      ]);

      if (summaryRes.error) throw summaryRes.error;
      if (statementRes.error) throw statementRes.error;

      const sourceMap = new Map<string, { source: string | null; source_id: string | null }>(
        (sourceRes?.data || []).map((r: any) => [r.id, { source: r.source, source_id: r.source_id }])
      );
      const creatorIds = Array.from(new Set((sourceRes?.data || []).map((r: any) => r.created_by).filter(Boolean)));
      (sourceRes?.data || []).forEach((entry: any) => {
        if (entry.edited_by) creatorIds.push(entry.edited_by);
      });
      (transactionRes?.data || []).forEach((transaction: any) => {
        if (transaction.recorded_by) creatorIds.push(transaction.recorded_by);
      });
      (paymentRes?.data || []).forEach((payment: any) => {
        if (payment.created_by) creatorIds.push(payment.created_by);
        const recordedBy = payment.notes?.match(/\[recorded_by:([^\]]+)\]/)?.[1];
        if (recordedBy) creatorIds.push(recordedBy);
        if (payment.edited_by) creatorIds.push(payment.edited_by);
      });
      const creatorNames = new Map<string, string>();
      if (creatorIds.length > 0) {
        const { data: profiles } = await client.from("profiles").select("id, full_name").in("id", creatorIds);
        (profiles || []).forEach((profile: any) => creatorNames.set(profile.id, profile.full_name || "User"));
      }
      const currentUserName =
        creatorNames.get(authData.user?.id || "") ||
        authData.user?.user_metadata?.full_name ||
        authData.user?.email ||
        "Finance Officer";

      const s = Array.isArray(summaryRes.data) ? summaryRes.data[0] : summaryRes.data;

      const summary: LedgerSummary = s
        ? {
            total_charged: num(s.total_charged),
            total_paid: num(s.total_paid),
            total_discounts: num(s.total_discounts),
            total_written_off: num(s.total_written_off),
            balance: num(s.balance),
            last_payment_date: s.last_payment_date ?? null,
          }
        : EMPTY_SUMMARY;

      const entries: LedgerRow[] = (statementRes.data || []).map((r: any) => ({
        id: r.id,
        entry_date: r.entry_date,
        entry_type: r.entry_type,
        description: r.description,
        reason: r.reason,
        academic_year: r.academic_year,
        term: r.term,
        grade_name: r.grade_name,
        charge: num(r.charge),
        credit: num(r.credit),
        running_balance: num(r.running_balance),
        source: sourceMap.get(r.id)?.source ?? null,
        source_id: sourceMap.get(r.id)?.source_id ?? null,
        created_by_name: (() => {
          const source = sourceRes?.data?.find((item: any) => item.id === r.id);
          const transaction = transactionRes?.data?.find((item: any) => item.id === source?.source_id);
          const payment = paymentRes?.data?.find((item: any) => item.id === source?.source_id);
          const recordedBy = payment?.notes?.match(/\[recorded_by:([^\]]+)\]/)?.[1];
          const creatorId = source?.created_by || transaction?.recorded_by || payment?.created_by || recordedBy;
          const isUserCreatedEntry = source?.source === "manual" || source?.source === "fee_transaction" || source?.source === "fee_payment";
          return creatorNames.get(creatorId) || (isUserCreatedEntry ? currentUserName : "System generated");
        })(),
        edited_by_name: (() => {
          const source = sourceRes?.data?.find((item: any) => item.id === r.id);
          const payment = paymentRes?.data?.find((item: any) => item.id === source?.source_id);
          return creatorNames.get(source?.edited_by || payment?.edited_by) ?? null;
        })(),
      }));

      return { summary, entries };
    },
  });

  const addEntry = useMutation({
    mutationFn: async (input: {
      entry_type: LedgerEntryType;
      amount: number;
      entry_date: string;
      description: string;
      reason?: string;
      academic_year?: string | null;
      term?: string | null;
      grade_id?: string | null;
      /** For reversals: true adds the amount back to the balance, false reduces it. */
      increases_balance?: boolean;
    }) => {
      if (!learnerId) throw new Error(t("No learner selected"));

      // charges increase what is owed, everything else reduces it
      const increasesBalance =
        input.entry_type === "reversal"
          ? input.increases_balance !== false
          : input.entry_type === "charge" ||
            input.entry_type === "opening_balance" ||
            input.entry_type === "carry_forward";
      const rpcPayload = {
        p_learner_id: learnerId,
        p_entry_type: input.entry_type,
        p_amount: Math.abs(input.amount),
        p_entry_date: input.entry_date,
        p_description: input.description,
        p_reason: input.reason || null,
        p_academic_year: input.academic_year || null,
        p_term: input.term || null,
        p_grade_id: input.grade_id || null,
        p_increases_balance: increasesBalance,
      };

      const { error: rpcError } = await (azureApi as any).rpc(
        "add_manual_learner_fee_entry",
        rpcPayload,
      );

      if (rpcError?.code === "PGRST202") {
        const { data: userData } = await azureApi.auth.getUser();
        const { error } = await (azureApi as any).from("fee_ledger_entries").insert({
          learner_id: learnerId,
          entry_type: input.entry_type,
          entry_date: input.entry_date,
          description: input.description,
          reason: input.reason || null,
          amount: Math.abs(input.amount) * (increasesBalance ? 1 : -1),
          academic_year: input.academic_year || null,
          term: input.term || null,
          grade_id: input.grade_id || null,
          source: "manual",
          created_by: userData?.user?.id ?? null,
        });
        if (error) throw error;
        return;
      }

      if (rpcError) throw rpcError;
    },
    onSuccess: async () => {
      toast({ title: t("Saved"), description: t("The learner's fee account has been updated.") });
      await queryClient.invalidateQueries({ queryKey: ["learnerLedger", learnerId] });
      await queryClient.refetchQueries({ queryKey: ["learnerLedger", learnerId] });
      queryClient.invalidateQueries({ queryKey: ["financeOverview"] });
      queryClient.invalidateQueries({ queryKey: ["learnerDetail", learnerId] });
      queryClient.invalidateQueries({ queryKey: ["feeBalances"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
    },
    onError: (error: any) => {
      toast({
        title: t("Could not save"),
        description: error?.message || t("Please try again."),
        variant: "destructive",
      });
    },
  });

  const refreshAll = () => {
    queryClient.invalidateQueries({ queryKey: ["learnerLedger", learnerId] });
    queryClient.invalidateQueries({ queryKey: ["learnerDetail", learnerId] });
    queryClient.invalidateQueries({ queryKey: ["feeBalances"] });
    queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
    queryClient.invalidateQueries({ queryKey: ["transactions"] });
    queryClient.invalidateQueries({ queryKey: ["financeOverview"] });
  };

  /** Manual adjustments and recorded payments can be removed. */
  const deleteEntry = useMutation({
    mutationFn: async (entry: LedgerRow) => {
      const client = azureApi as any;
      const { error } = await client.rpc("delete_learner_fee_entry", {
        p_entry_id: entry.id,
      });
      if (!error) return;

      if (error.code !== "PGRST202") throw error;

      if (entry.source === "fee_transaction" && entry.source_id) {
        const { error: transactionError } = await client.from("fee_transactions").delete().eq("id", entry.source_id);
        if (transactionError) throw transactionError;
        return;
      }

      if (entry.source === "fee_payment" && entry.source_id) {
        const { error: paymentError } = await client.from("fee_payments").delete().eq("id", entry.source_id);
        if (paymentError) throw paymentError;
        return;
      }

      if (entry.source === "manual") {
        const { error: manualError } = await client.from("fee_ledger_entries").delete().eq("id", entry.id).eq("source", "manual");
        if (manualError) throw manualError;
        return;
      }

      throw error;
    },
    onSuccess: () => {
      toast({ title: t("Entry removed"), description: t("The account balance has been recalculated.") });
      refreshAll();
    },
    onError: (error: any) => {
      toast({
        title: t("Could not remove entry"),
        description: error?.message || t("Please try again."),
        variant: "destructive",
      });
    },
  });

  /** Edit a recorded payment: amount, date, method and reference. */
  const updatePayment = useMutation({
    mutationFn: async (input: {
      entry: LedgerRow;
      amount: number;
      entry_date: string;
      payment_method: string;
      reference?: string;
    }) => {
      const client = azureApi as any;
      const amount = Math.abs(input.amount);
      const ref = (input.reference || "").trim();

      if (input.entry.source === "fee_transaction" && input.entry.source_id) {
        const { error } = await client
          .from("fee_transactions")
          .update({
            amount_paid: amount,
            payment_date: input.entry_date,
            payment_method: input.payment_method,
            reference_number: ref || null,
          })
          .eq("id", input.entry.source_id);
        if (error) throw error;
        return;
      }

      if (input.entry.source === "fee_payment" && input.entry.source_id) {
        const { data: authData } = await azureApi.auth.getUser();
        const { error } = await client
          .from("fee_payments")
          .update({
            amount_paid: amount,
            payment_date: input.entry_date,
            payment_method: input.payment_method,
            receipt_number: ref || null,
            edited_by: authData.user?.id || null,
          })
          .eq("id", input.entry.source_id);
        if (error) throw error;
        return;
      }

      if (input.entry.source !== "manual") {
        throw new Error(t("This line comes from an invoice and cannot be edited here."));
      }

      const methodLabel = input.payment_method.replace("_", " ");
      const { error } = await client
        .from("fee_ledger_entries")
        .update({
          amount: -amount,
          entry_date: input.entry_date,
          description: `${t("Payment received")} — ${methodLabel}${ref ? ` (${t("Ref")}: ${ref})` : ""}`,
          edited_by: (await azureApi.auth.getUser()).data.user?.id ?? null,
        })
        .eq("id", input.entry.id)
        .eq("source", "manual");
      if (error) throw error;
    },
    onSuccess: () => {
      toast({ title: t("Payment updated"), description: t("The fee account has been recalculated.") });
      refreshAll();
    },
    onError: (error: any) => {
      toast({
        title: t("Could not update payment"),
        description: error?.message || t("Please try again."),
        variant: "destructive",
      });
    },
  });

  return {
    summary: data?.summary || EMPTY_SUMMARY,
    entries: data?.entries || [],
    loading: isLoading,
    refetch,
    addEntry,
    deleteEntry,
    updatePayment,
  };
}
