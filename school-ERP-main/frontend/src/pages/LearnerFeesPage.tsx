import { useEffect, useRef, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import LearnerFeeStructures from "@/pages/LearnerFeeStructures";
import { DollarSign, Receipt, FileText, Wallet, Percent, Gift } from "lucide-react";
import { format } from "date-fns";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { LearnerFeeStatement, StatementGroup, StatementRow } from "@/components/Finance/LearnerFeeStatement";
import { fetchLearnerFeesData, readFeesPrefetch, RawFeesPayload } from "@/utils/learnerPortalPrefetch";
import { useLanguage } from "@/contexts/LanguageContext";

function getPrefetchedStatement(rows: RawFeesPayload["statementRows"]) {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { groups: [] as StatementGroup[], debit: 0, credit: 0, balance: 0 };
  }

  const groups = new Map<string, StatementGroup>();
  let debit = 0;
  let credit = 0;
  let balance = 0;

  rows.forEach((row) => {
    const charge = Number(row.charge || 0);
    const payment = Number(row.credit || 0);
    const key = row.academic_year && row.term ? `${row.term}|${row.academic_year}` : "unallocated";
    const label = row.academic_year && row.term
      ? `${String(row.term).replace("_", " ").toUpperCase()} ${row.academic_year}`
      : "OTHER ENTRIES";

    if (!groups.has(key)) groups.set(key, { label, rows: [] });
    groups.get(key)!.rows.push({
      date: row.entry_date,
      ref: "",
      description: (row.description || String(row.entry_type || "").replace(/_/g, " ")).toUpperCase(),
      debit: charge,
      credit: payment,
      balance: Number(row.running_balance || 0),
    });

    debit += charge;
    credit += payment;
    balance = Number(row.running_balance || 0);
  });

  return { groups: Array.from(groups.values()), debit, credit, balance };
}


export default function LearnerFeesPage() {
  const { t: translatePage } = useLanguage();
  const { user } = useAuth();
  const { toast } = useToast();
  const learnerContext = useOutletContext<{ learnerDetails: any }>();
  const learner = user?.data;
  const learnerDetails = learnerContext?.learnerDetails;
  const prefetchedFees = readFeesPrefetch(learner?.id);
  const prefetchedStatement = getPrefetchedStatement(prefetchedFees?.statementRows);
  const [loading, setLoading] = useState(!prefetchedFees);
  const [financeTab, setFinanceTab] = useState("statement");
  const [feeInfo, setFeeInfo] = useState({
    totalAccumulatedFees: 0,
    totalPaid: 0,
    totalBalance: 0,
    currentTermFees: 0,
    currentTermPaid: 0,
    currentTermBalance: 0,
    currentYearFees: 0,
    currentYearPaid: 0,
    currentYearBalance: 0,
    payments: [] as any[],
    discounts: [] as { reason: string; amount: number; term: string; year: string }[],
    totalDiscount: 0,
    individualDiscount: null as { percentage: number; reason: string; isActive: boolean } | null,
    discountScope: "",
    statementGroups: prefetchedStatement.groups,
    statementDebit: prefetchedStatement.debit,
    statementCredit: prefetchedStatement.credit,
    statementBalance: prefetchedStatement.balance,
  });


  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (learner?.id) {
      fetchFeeData();
    }
    // Only re-run when the learner (or their grade) actually changes,
    // so the page does not flash its skeleton twice on open.
  }, [learner?.id, learnerDetails?.current_grade_id, learnerDetails?.boarding_status]);

  const fetchFeeData = async () => {
    if (!learner) return;

    try {
      // Keep the current content on screen for refreshes / prefetched data
      if (!hasLoadedRef.current && !readFeesPrefetch(learner.id)) {
        setLoading(true);
      }

      // Get learner's grade ID and boarding status from context or learner data
      const gradeId = learnerDetails?.current_grade_id || learner.current_grade_id;
      const boardingStatus = learnerDetails?.boarding_status || learner.boarding_status;

      // Use data prefetched before the page opened when it is still fresh
      const prefetched: RawFeesPayload =
        readFeesPrefetch(learner.id) || (await fetchLearnerFeesData(learner.id));
      const invoices = prefetched.invoices;

      // Helper: amount carried forward on an invoice (already counted in earlier invoices)
      const carriedForwardOf = (inv: any) => {
        const items = inv?.invoice_line_items || [];
        return items
          .filter((it: any) => /previous balance carried forward/i.test(it.item_name || ''))
          .reduce((s: number, it: any) => s + Number(it.amount || 0), 0);
      };

      const transactions = prefetched.transactions;
      const feePayments = prefetched.feePayments;
      const learnerDiscount = prefetched.learnerDiscount;

      // Calculate totals including discounts (exclude carried-forward portions to avoid double counting)
      const totalAccumulatedFromInvoices = invoices?.reduce((sum, inv) => sum + Math.max(0, Number(inv.total_amount) - carriedForwardOf(inv)), 0) || 0;
      const totalDiscountFromInvoices = invoices?.reduce((sum, inv) => sum + Number(inv.discount_amount || 0), 0) || 0;
      const totalPaidFromTransactions = transactions?.reduce((sum, t) => sum + Number(t.amount_paid), 0) || 0;
      const totalPaidFromFeePayments = feePayments?.reduce((sum, p) => sum + Number(p.amount_paid), 0) || 0;
      let totalAccumulated = totalAccumulatedFromInvoices;
      let totalDiscount = totalDiscountFromInvoices;
      let totalPaid = totalPaidFromTransactions + totalPaidFromFeePayments;
      let totalBalance = invoices?.reduce((sum, inv) => sum + Math.max(0, Number(inv.balance_due || 0) - carriedForwardOf(inv)), 0) || 0;

      // Preferred source of truth: the learner's running fee account
      try {
        {
          const summary = prefetched.ledgerSummary;
          if (summary) {
            totalAccumulated = Number(summary.total_charged || 0);
            totalDiscount = Number(summary.total_discounts || 0);
            totalPaid = Number(summary.total_paid || 0);
            totalBalance = Math.max(0, Number(summary.balance || 0));
          }
        }
      } catch {
        // fall back to the invoice-based figures
      }


      // Extract discount information from invoices
      const discounts = invoices
        ?.filter(inv => inv.discount_amount > 0 && inv.discount_reason)
        .map(inv => ({
          reason: inv.discount_reason,
          amount: Number(inv.discount_amount),
          term: inv.term,
          year: inv.academic_year,
        })) || [];

      // Get current period
      const { data: currentPeriod } = await azureApi
        .from("academic_periods")
        .select("*")
        .eq("is_current", true)
        .maybeSingle();

      let currentTermFees = 0;
      let currentTermPaid = 0;
      let currentTermDiscount = 0;
      let currentYearFees = 0;
      let currentYearPaid = 0;
      let currentYearDiscount = 0;

      if (currentPeriod) {
        // Fetch fee structures for the learner's grade for the current academic year
        // This gives us the PROJECTED year fees based on fee structure, not just invoices
        let feeStructures: any[] = [];
        if (gradeId) {
          const { data } = await azureApi
            .from("fee_structures")
            .select("term, amount, boarding_status")
            .eq("grade_id", gradeId)
            .eq("academic_year", currentPeriod.academic_year);
          feeStructures = data || [];

          // Calculate projected year fees from fee structures (all 3 terms)
          const terms = ['term_1', 'term_2', 'term_3'];
          terms.forEach(term => {
            const exactMatch = feeStructures.find(fs => fs.term === term && fs.boarding_status === boardingStatus);
            const nullMatch = feeStructures.find(fs => fs.term === term && fs.boarding_status === null);
            const structure = exactMatch || nullMatch;
            if (structure) {
              currentYearFees += Number(structure.amount);
            }
          });

          // Current term fees come from the matching fee structure (authoritative source)
          const exactTerm = feeStructures.find(fs => fs.term === currentPeriod.term && fs.boarding_status === boardingStatus);
          const nullTerm = feeStructures.find(fs => fs.term === currentPeriod.term && fs.boarding_status === null);
          const currentTermStructure = exactTerm || nullTerm;
          if (currentTermStructure) {
            currentTermFees = Number(currentTermStructure.amount);
          }
        }

        // Discount + paid amounts for current term (from invoice/transactions)
        if (invoices) {
          const currentInvoice = invoices.find(
            inv => inv.academic_year === currentPeriod.academic_year && inv.term === currentPeriod.term
          );

          if (currentInvoice) {
            currentTermDiscount = Number(currentInvoice.discount_amount || 0);
            // Fallback: if no fee structure found, use invoice amount minus carry-forward
            if (currentTermFees === 0) {
              currentTermFees = Math.max(0, Number(currentInvoice.total_amount) - carriedForwardOf(currentInvoice));
            }
          }

          const currentTermTransactions = transactions?.filter(
            t => t.invoice?.academic_year === currentPeriod.academic_year &&
                 t.invoice?.term === currentPeriod.term
          ) || [];

          const currentTermFeePayments = feePayments?.filter(
            p => p.fee_structure?.academic_year === currentPeriod.academic_year &&
                 p.fee_structure?.term === currentPeriod.term
          ) || [];

          currentTermPaid =
            currentTermTransactions.reduce((sum, t) => sum + Number(t.amount_paid), 0) +
            currentTermFeePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);

          // Calculate discounts from current year invoices
          const currentYearInvoices = invoices.filter(
            inv => inv.academic_year === currentPeriod.academic_year
          );
          currentYearDiscount = currentYearInvoices.reduce((sum, inv) => sum + Number(inv.discount_amount || 0), 0);
        }

        // Calculate payments made in the current year.
        // Unlinked payments fall back to the calendar year of the payment date so
        // money received is never dropped from the year balance.
        const yearOfDate = (d: any) => (d ? String(new Date(d).getFullYear()) : "");

        const currentYearTransactions = transactions?.filter(
          t => (t.invoice?.academic_year
            ? t.invoice.academic_year === currentPeriod.academic_year
            : yearOfDate(t.payment_date) === String(currentPeriod.academic_year))
        ) || [];

        const currentYearFeePayments = feePayments?.filter(
          p => (p.fee_structure?.academic_year
            ? p.fee_structure.academic_year === currentPeriod.academic_year
            : yearOfDate(p.payment_date) === String(currentPeriod.academic_year))
        ) || [];

        currentYearPaid =
          currentYearTransactions.reduce((sum, t) => sum + Number(t.amount_paid), 0) +
          currentYearFeePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);
      }

      // Combine all payments
      const allPayments = [
        ...(transactions || []).map(txn => ({
          id: txn.id,
          amount_paid: txn.amount_paid,
          payment_date: txn.payment_date,
          payment_method: txn.payment_method,
          receipt_number: txn.receipt_number || txn.transaction_number,
          type: 'transaction'
        })),
        ...(feePayments || []).map(pmt => ({
          id: pmt.id,
          amount_paid: pmt.amount_paid,
          payment_date: pmt.payment_date,
          payment_method: pmt.payment_method || 'Payment',
          receipt_number: pmt.receipt_number,
          type: 'legacy'
        }))
      ].sort((a, b) => new Date(b.payment_date).getTime() - new Date(a.payment_date).getTime());

      // ---- Build the running fee statement (debit / credit / balance per term) ----
      type RawEntry = {
        date: string;
        ref: string;
        description: string;
        debit: number;
        credit: number;
        year: string | null;
        term: string | null;
      };

      const rawEntries: RawEntry[] = [];

      (invoices || []).forEach((inv: any) => {
        const charge = Math.max(0, Number(inv.total_amount || 0) - carriedForwardOf(inv));
        if (charge > 0) {
          rawEntries.push({
            date: inv.invoice_date || inv.created_at,
            ref: inv.invoice_number || "",
            description: "STANDARD INVOICE",
            debit: charge,
            credit: 0,
            year: inv.academic_year,
            term: inv.term,
          });
        }
        const disc = Number(inv.discount_amount || 0);
        if (disc > 0) {
          rawEntries.push({
            date: inv.invoice_date || inv.created_at,
            ref: inv.invoice_number || "",
            description: `DISCOUNT${inv.discount_reason ? ` - ${inv.discount_reason}` : ""}`,
            debit: 0,
            credit: disc,
            year: inv.academic_year,
            term: inv.term,
          });
        }
      });

      (transactions || []).forEach((txn: any) => {
        rawEntries.push({
          date: txn.payment_date,
          ref: txn.receipt_number || txn.transaction_number || "",
          description: `${String(txn.payment_method || "PAYMENT").replace(/_/g, " ").toUpperCase()} PAYMENT`,
          debit: 0,
          credit: Number(txn.amount_paid || 0),
          year: txn.invoice?.academic_year || null,
          term: txn.invoice?.term || null,
        });
      });

      (feePayments || []).forEach((pmt: any) => {
        rawEntries.push({
          date: pmt.payment_date,
          ref: pmt.receipt_number || "",
          description: `${String(pmt.payment_method || "PAYMENT").replace(/_/g, " ").toUpperCase()} PAYMENT`,
          debit: 0,
          credit: Number(pmt.amount_paid || 0),
          year: pmt.fee_structure?.academic_year || null,
          term: pmt.fee_structure?.term || null,
        });
      });

      rawEntries.sort((a, b) => new Date(a.date || 0).getTime() - new Date(b.date || 0).getTime());

      const groupKeyOf = (e: RawEntry) =>
        e.year && e.term ? `${e.term}|${e.year}` : "unallocated";
      const groupLabelOf = (e: RawEntry) =>
        e.year && e.term
          ? `${String(e.term).replace("_", " ").toUpperCase()} ${e.year}`
          : "OTHER ENTRIES";

      let running = 0;
      let statementDebit = 0;
      let statementCredit = 0;
      const groupMap = new Map<string, StatementGroup>();

      rawEntries.forEach((e) => {
        running += e.debit - e.credit;
        statementDebit += e.debit;
        statementCredit += e.credit;
        const key = groupKeyOf(e);
        if (!groupMap.has(key)) groupMap.set(key, { label: groupLabelOf(e), rows: [] });
        const row: StatementRow = {
          date: e.date,
          ref: e.ref,
          description: e.description,
          debit: e.debit,
          credit: e.credit,
          balance: running,
        };
        groupMap.get(key)!.rows.push(row);
      });

      let statementGroups = Array.from(groupMap.values());

      // Preferred source of truth: the learner's running fee account (ledger)
      try {
        {
          const ledgerRows = prefetched.statementRows;
          if (Array.isArray(ledgerRows) && ledgerRows.length > 0) {
            const ledgerGroups = new Map<string, StatementGroup>();
            let lDebit = 0;
            let lCredit = 0;
            let lBalance = 0;
            ledgerRows.forEach((r: any) => {
              const charge = Number(r.charge || 0);
              const credit = Number(r.credit || 0);
              lDebit += charge;
              lCredit += credit;
              lBalance = Number(r.running_balance || 0);
              const key = r.academic_year && r.term ? `${r.term}|${r.academic_year}` : "unallocated";
              const label =
                r.academic_year && r.term
                  ? `${String(r.term).replace("_", " ").toUpperCase()} ${r.academic_year}`
                  : "OTHER ENTRIES";
              if (!ledgerGroups.has(key)) ledgerGroups.set(key, { label, rows: [] });
              ledgerGroups.get(key)!.rows.push({
                date: r.entry_date,
                ref: "",
                description: (r.description || String(r.entry_type || "").replace(/_/g, " ")).toUpperCase(),
                debit: charge,
                credit,
                balance: Number(r.running_balance || 0),
              });
            });
            statementGroups = Array.from(ledgerGroups.values());
            statementDebit = lDebit;
            statementCredit = lCredit;
            running = lBalance;
          }
        }
      } catch {
        // keep the invoice-based statement
      }


      // Parse individual discount
      const individualDiscount = learnerDiscount ? {
        percentage: Number(learnerDiscount.discount_percentage),
        reason: learnerDiscount.discount_reason || '',
        isActive: learnerDiscount.is_active,
        appliesToYear: learnerDiscount.applies_to_year || null,
        appliesToTerm: learnerDiscount.applies_to_term || null,
      } : null;

      // Apply individual discount to projected year fees if active
      let projectedYearDiscount = 0;
      if (individualDiscount?.isActive && currentYearFees > 0 && currentPeriod) {
        const appliesToCurrentYear =
          !individualDiscount.appliesToYear ||
          individualDiscount.appliesToYear === currentPeriod.academic_year;
        if (appliesToCurrentYear) {
          if (individualDiscount.appliesToTerm) {
            if (gradeId) {
              const termStructure = (await azureApi
                .from("fee_structures")
                .select("amount, boarding_status")
                .eq("grade_id", gradeId)
                .eq("academic_year", currentPeriod.academic_year)
                .eq("term", individualDiscount.appliesToTerm as "term_1" | "term_2" | "term_3")
              ).data || [];
              const exactMatch = termStructure.find((fs: any) => fs.boarding_status === boardingStatus);
              const nullMatch = termStructure.find((fs: any) => fs.boarding_status === null);
              const base = Number((exactMatch || nullMatch)?.amount || 0);
              projectedYearDiscount = base * (individualDiscount.percentage / 100);
            }
          } else {
            projectedYearDiscount = currentYearFees * (individualDiscount.percentage / 100);
          }
        }
      }

      const discountScope = individualDiscount
        ? !individualDiscount.appliesToYear
          ? "All years and terms"
          : individualDiscount.appliesToTerm
            ? `${individualDiscount.appliesToYear} ${String(individualDiscount.appliesToTerm).replace("_", " ").toUpperCase()}`
            : `${individualDiscount.appliesToYear} (All terms)`
        : "";

      setFeeInfo({
        totalAccumulatedFees: totalAccumulated,
        totalPaid,
        totalBalance,
        currentTermFees,
        currentTermPaid,
        currentTermBalance: Math.max(0, currentTermFees - currentTermDiscount - currentTermPaid),
        currentYearFees,
        currentYearPaid,
        // Invoice discounts and the learner's percentage discount describe the same
        // relief, so take the larger of the two instead of subtracting both.
        currentYearBalance: Math.max(
          0,
          currentYearFees - Math.max(currentYearDiscount, projectedYearDiscount) - currentYearPaid,
        ),
        payments: allPayments,
        discounts,
        totalDiscount,
        individualDiscount,
        discountScope,
        statementGroups,
        statementDebit,
        statementCredit,
        statementBalance: running,
      });

    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      hasLoadedRef.current = true;
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <Skeleton className="h-12 w-64 mb-8" />
        <div className="grid gap-4 md:grid-cols-4 mb-6">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  const effectiveBoardingStatus = learnerDetails?.boarding_status || learner?.boarding_status;
  const boardingStatusLabel = effectiveBoardingStatus === 'boarder' ? 'Boarder' : 
                               effectiveBoardingStatus === 'day_scholar' ? 'Day Scholar' : 'Student';

  return (
    <div className="container mx-auto px-2 sm:px-4 py-4 sm:py-8 max-w-full overflow-x-hidden text-[15px]">
      <Tabs value={financeTab} onValueChange={setFinanceTab} className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-2 border-0 bg-transparent p-0 sm:w-auto sm:min-w-[360px]">
          <TabsTrigger
            value="statement"
            className="flex min-h-12 items-center justify-center gap-2 rounded-none border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            <FileText className="h-4 w-4 shrink-0" />
            <span>{translatePage("Statement")}</span>
          </TabsTrigger>
          <TabsTrigger
            value="structure"
            className="flex min-h-12 items-center justify-center gap-2 rounded-none border-b-2 border-transparent px-3 py-2.5 text-sm font-medium text-muted-foreground transition-all hover:text-foreground data-[state=active]:border-primary data-[state=active]:text-primary"
          >
            <Wallet className="h-4 w-4 shrink-0" />
            <span>{translatePage("Fee Structure")}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="statement" className="mt-4">
      {/* Fee Statement */}
      <div className="mt-3 w-full max-w-full sm:mt-4">
        <LearnerFeeStatement
          groups={feeInfo.statementGroups}
          totalDebit={feeInfo.statementDebit}
          totalCredit={feeInfo.statementCredit}
          totalBalance={feeInfo.statementBalance}
          learnerName={`${learnerDetails?.first_name || learner?.first_name || ""} ${learnerDetails?.last_name || learner?.last_name || ""}`.trim()}
          admissionNumber={learnerDetails?.admission_number || learner?.admission_number || "-"}
          gradeName={learnerDetails?.current_grade?.name || learner?.current_grade?.name}
          streamName={learnerDetails?.current_stream?.name || learner?.current_stream?.name}
          boardingLabel={boardingStatusLabel}
          admissionYear={
            learnerDetails?.admission_date
              ? String(new Date(learnerDetails.admission_date).getFullYear())
              : undefined
          }
        />
      </div>

        </TabsContent>

        <TabsContent value="structure" className="mt-4">
          <LearnerFeeStructures />
        </TabsContent>
      </Tabs>
    </div>
  );
}
