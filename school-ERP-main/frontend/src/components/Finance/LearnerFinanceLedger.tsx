import { useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Printer, Plus, Trash2, Loader2, Wallet, Pencil } from "lucide-react";
import { formatCurrency } from "@/lib/currency";
import { printElements } from "@/utils/printDocument";
import { useLearnerLedger, type LedgerEntryType, type LedgerRow } from "@/hooks/useLearnerLedger";
import {
  LearnerFeeStatement,
  type StatementGroup,
} from "@/components/Finance/LearnerFeeStatement";
import { useLanguage } from "@/contexts/LanguageContext";

const ENTRY_OPTIONS: { value: LedgerEntryType; label: string; help: string }[] = [
  { value: "charge", label: "Add charge", help: "Adds to what the learner owes" },
  { value: "payment", label: "Record payment", help: "Reduces the balance" },
  { value: "discount", label: "Discount / bursary", help: "Reduces the balance" },
  { value: "write_off", label: "Write off / waive", help: "Clears part of the balance" },
  { value: "opening_balance", label: "Opening balance", help: "Balance the learner joined with" },
  { value: "reversal", label: "Reversal / correction", help: "Cancels a wrong entry — choose its effect below" },
];

const PAYMENT_METHODS = [
  { value: "cash", label: "Cash" },
  { value: "mpesa", label: "M-Pesa" },
  { value: "bank", label: "Bank deposit" },
  { value: "cheque", label: "Cheque" },
  { value: "other", label: "Other" },
];

const TERMS = [
  { value: "term_1", label: "Term 1" },
  { value: "term_2", label: "Term 2" },
  { value: "term_3", label: "Term 3" },
];

const TYPE_STYLES: Record<string, string> = {
  charge: "bg-red-50 text-red-700 border-red-200",
  carry_forward: "bg-orange-50 text-orange-700 border-orange-200",
  opening_balance: "bg-orange-50 text-orange-700 border-orange-200",
  payment: "bg-emerald-50 text-emerald-700 border-emerald-200",
  discount: "bg-blue-50 text-blue-700 border-blue-200",
  write_off: "bg-violet-50 text-violet-700 border-violet-200",
  reversal: "bg-slate-100 text-slate-700 border-slate-200",
};

const typeLabel = (t: string) =>
  t.split("_").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

const termLabel = (t?: string | null) =>
  t ? t.replace("term_", "Term ") : "—";

interface Props {
  learnerId: string;
  learnerName: string;
  admissionNumber?: string;
  gradeId?: string | null;
  academicYear?: string;
  currentTerm?: string;
  gradeName?: string;
  streamName?: string;
  boardingLabel?: string;
  showBalanceByTerm?: boolean;
  showActions?: boolean;
  showOfficialStatement?: boolean;
  showAccountEntries?: boolean;
  showPaymentAction?: boolean;
}

export default function LearnerFinanceLedger({
  learnerId,
  learnerName,
  admissionNumber,
  gradeId,
  academicYear,
  currentTerm,
  gradeName,
  streamName,
  boardingLabel,
  showBalanceByTerm = true,
  showActions = true,
  showOfficialStatement = true,
  showAccountEntries = true,
  showPaymentAction = true,
}: Props) {
  const { t } = useLanguage();
  const { summary, entries, loading, addEntry, deleteEntry, updatePayment } =
    useLearnerLedger(learnerId);
  const statementRef = useRef<HTMLDivElement>(null);

  const [showForm, setShowForm] = useState(false);
  const [entryType, setEntryType] = useState<LedgerEntryType>("charge");
  const [amount, setAmount] = useState("");
  const [entryDate, setEntryDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState("");
  const [reason, setReason] = useState("");
  const [reversalEffect, setReversalEffect] = useState<"increase" | "decrease">("increase");
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [reference, setReference] = useState("");
  const [term, setTerm] = useState<string>(currentTerm && currentTerm.startsWith("term_") ? currentTerm : "term_1");
  const [year, setYear] = useState(academicYear || String(new Date().getFullYear()));

  // Editing an existing payment
  const [editEntry, setEditEntry] = useState<LedgerRow | null>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editMethod, setEditMethod] = useState("cash");
  const [editReference, setEditReference] = useState("");

  const openEdit = (e: LedgerRow) => {
    const desc = e.description || "";
    const matched = PAYMENT_METHODS.find((m) =>
      new RegExp(m.label.replace("-", "[- ]?"), "i").test(desc)
    );
    const refMatch = desc.match(/(?:Ref:\s*)([^)]+)\)/i);
    setEditEntry(e);
    setEditAmount(String(e.credit || e.charge || ""));
    setEditDate(e.entry_date?.slice(0, 10) || new Date().toISOString().slice(0, 10));
    setEditMethod(matched?.value || "cash");
    setEditReference(refMatch ? refMatch[1].trim() : "");
  };

  const submitEdit = async () => {
    if (!editEntry) return;
    const value = Number(editAmount);
    if (!value || value <= 0) return;
    await updatePayment.mutateAsync({
      entry: editEntry,
      amount: value,
      entry_date: editDate,
      payment_method: editMethod,
      reference: editReference,
    });
    setEditEntry(null);
  };

  const periodSummary = useMemo(() => {
    const map = new Map<
      string,
      { year: string; term: string; grade: string; charged: number; credited: number }
    >();
    entries.forEach((e) => {
      const key = `${e.academic_year || "—"}|${e.term || "—"}`;
      const row =
        map.get(key) || {
          year: e.academic_year || "—",
          term: e.term || "—",
          grade: e.grade_name || "—",
          charged: 0,
          credited: 0,
        };
      row.charged += e.charge;
      row.credited += e.credit;
      if (e.grade_name) row.grade = e.grade_name;
      map.set(key, row);
    });
    return Array.from(map.values()).sort((a, b) =>
      a.year === b.year ? a.term.localeCompare(b.term) : a.year.localeCompare(b.year)
    );
  }, [entries]);

  // Build the same printable statement the learner sees in their portal
  const { statementGroups, statementTotals } = useMemo(() => {
    const map = new Map<string, StatementGroup>();
    let debit = 0;
    let credit = 0;
    entries.forEach((e) => {
      debit += e.charge;
      credit += e.credit;
      const key =
        e.academic_year && e.term ? `${e.academic_year}|${e.term}` : "unallocated";
      const label =
        e.academic_year && e.term
          ? `${String(e.term).replace("_", " ").toUpperCase()} ${e.academic_year}`
          : "OTHER ENTRIES";
      if (!map.has(key)) map.set(key, { label, rows: [] });
      map.get(key)!.rows.push({
        date: e.entry_date,
        ref: typeLabel(e.entry_type),
        description: e.description || typeLabel(e.entry_type),
        debit: e.charge,
        credit: e.credit,
        balance: e.running_balance,
      });
    });
    return {
      statementGroups: Array.from(map.values()),
      statementTotals: { debit, credit, balance: debit - credit },
    };
  }, [entries]);

  const resetForm = () => {
    setAmount("");
    setDescription("");
    setReason("");
    setReference("");
  };

  const openPaymentForm = () => {
    setEntryType("payment");
    setShowForm(true);
  };

  const handleSubmit = async () => {
    const value = Number(amount);
    if (!value || value <= 0) return;
    const methodLabel =
      PAYMENT_METHODS.find((m) => m.value === paymentMethod)?.label || paymentMethod;
    const baseDescription =
      description.trim() || ENTRY_OPTIONS.find((o) => o.value === entryType)!.label;
    const paymentDescription = `Payment received — ${methodLabel}${
      reference.trim() ? ` (Ref: ${reference.trim()})` : ""
    }`;
    await addEntry.mutateAsync({
      entry_type: entryType,
      amount: value,
      entry_date: entryDate,
      description:
        entryType === "payment"
          ? description.trim()
            ? `${description.trim()} — ${methodLabel}${reference.trim() ? ` (Ref: ${reference.trim()})` : ""}`
            : paymentDescription
          : baseDescription,
      reason: reason.trim(),
      academic_year: year || null,
      term: term || null,
      grade_id: gradeId || null,
      increases_balance: reversalEffect === "increase",
    });
    resetForm();
    setShowForm(false);
  };

  const handlePrint = () => {
    if (statementRef.current) {
      printElements([statementRef.current], `Fee Statement - ${learnerName}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin actions */}
      {showActions && <Card className="rounded-xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
          <CardTitle className="text-sm font-semibold">{t("Adjust Fee Account")}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handlePrint}>
              <Printer className="h-3.5 w-3.5 mr-1.5" />  {t("Print statement")}
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={openPaymentForm}
            >
              <Wallet className="h-3.5 w-3.5 mr-1.5" />  {t("Record payment")}
            </Button>
            <Button variant="secondary" size="sm" className="h-8 text-xs" onClick={() => setShowForm((s) => !s)}>
              <Plus className="h-3.5 w-3.5 mr-1.5" /> {showForm ? "Close" : "New entry"}
            </Button>
          </div>
        </CardHeader>
        {showForm && (
          <CardContent className="pt-0 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Entry type")}</Label>
                <Select value={entryType} onValueChange={(v) => setEntryType(v as LedgerEntryType)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {ENTRY_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value} className="text-sm">{t(o.label)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">
                  {ENTRY_OPTIONS.find((o) => o.value === entryType)?.help}
                </p>
              </div>
              {entryType === "reversal" && (
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("What this reversal does")}</Label>
                  <Select value={reversalEffect} onValueChange={(v) => setReversalEffect(v as "increase" | "decrease")}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="increase" className="text-sm">

                        {t("Cancel a payment or credit (adds back to balance)")}
                      </SelectItem>
                      <SelectItem value="decrease" className="text-sm">

                        {t("Cancel a charge (reduces the balance)")}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              {entryType === "payment" && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t("Payment method")}</Label>
                    <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {PAYMENT_METHODS.map((m) => (
                          <SelectItem key={m.value} value={m.value} className="text-sm">{t(m.label)}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t("Receipt / reference no.")}</Label>
                    <Input
                      value={reference}
                      onChange={(e) => setReference(e.target.value)}
                      className="h-9 text-sm"
                      placeholder={t("e.g. RCT-00123 or M-Pesa code")}
                    />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Amount (KSh)")}</Label>
                <Input
                  type="number"
                  min={0}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-9 text-sm"
                  placeholder="0"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Date")}</Label>
                <Input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Year")}</Label>
                  <Input value={year} onChange={(e) => setYear(e.target.value)} className="h-9 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Term")}</Label>
                  <Select value={term} onValueChange={setTerm}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {TERMS.map((term) => (
                        <SelectItem key={term.value} value={term.value} className="text-sm">{t(term.label)}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Description")}</Label>
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="h-9 text-sm"
                  placeholder={t("e.g. Lost textbook, Trip contribution")}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Reason (recorded with your name)")}</Label>
                <Textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  className="text-sm min-h-[38px]"
                  rows={1}
                  placeholder={t("Why this adjustment is being made")}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setShowForm(false)}>

                {t("Cancel")}
              </Button>
              <Button
                size="sm"
                className="h-8 text-xs"
                onClick={handleSubmit}
                disabled={addEntry.isPending || !Number(amount)}
              >
                {addEntry.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}

                {t("Save entry")}
              </Button>
            </div>
          </CardContent>
        )}
      </Card>}

      {/* Per term summary */}
      {showBalanceByTerm && <Card className="rounded-xl">
        <CardHeader className="py-3">
          <CardTitle className="text-sm font-semibold">{t("Balance by Term")}</CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-xs">{t("Year")}</TableHead>
                  <TableHead className="text-xs">{t("Term")}</TableHead>
                  <TableHead className="text-xs">{t("Grade")}</TableHead>
                  <TableHead className="text-xs text-right">{t("Billed")}</TableHead>
                  <TableHead className="text-xs text-right">{t("Paid / Credited")}</TableHead>
                  <TableHead className="text-xs text-right">{t("Outstanding")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {periodSummary.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-6">

                      {t("Nothing billed yet.")}
                    </TableCell>
                  </TableRow>
                ) : (
                  periodSummary.map((r) => {
                    const out = r.charged - r.credited;
                    return (
                      <TableRow key={`${r.year}-${r.term}`}>
                        <TableCell className="text-sm">{r.year}</TableCell>
                        <TableCell className="text-sm">{termLabel(r.term)}</TableCell>
                        <TableCell className="text-sm">{r.grade}</TableCell>
                        <TableCell className="text-sm text-right">{formatCurrency(r.charged)}</TableCell>
                        <TableCell className="text-sm text-right text-emerald-700">{formatCurrency(r.credited)}</TableCell>
                        <TableCell className={`text-sm text-right font-semibold ${out > 0 ? "text-red-700" : "text-emerald-700"}`}>
                          {formatCurrency(out)}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>}

      {/* Official statement (same document the learner sees) */}
      {showOfficialStatement && <LearnerFeeStatement
        elementId="admin-learner-fee-statement"
        groups={statementGroups}
        totalDebit={statementTotals.debit}
        totalCredit={statementTotals.credit}
        totalBalance={statementTotals.balance}
        learnerName={learnerName}
        admissionNumber={admissionNumber || ""}
        gradeName={gradeName}
        streamName={streamName}
        boardingLabel={boardingLabel}
      />}

      {/* Statement */}
      {showAccountEntries && <Card className="rounded-xl">
        <CardHeader className="flex flex-row items-center justify-between gap-2 py-3">
          <CardTitle className="text-sm font-semibold">{t("Account Entries")}</CardTitle>
          <div className="flex items-center gap-2">
            {showPaymentAction && (
              <Button size="sm" className="h-8 text-xs" onClick={openPaymentForm}>
                <Wallet className="mr-1.5 h-3.5 w-3.5" />  {t("Record payment")}
              </Button>
            )}
            <Button variant="secondary" size="sm" className="h-8 text-xs" onClick={() => setShowForm((s) => !s)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" /> {showForm ? "Close" : "New entry"}
            </Button>
          </div>
        </CardHeader>
        {showForm && (
          <CardContent className="border-b pt-0 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Entry type")}</Label>
                <Select value={entryType} onValueChange={(v) => setEntryType(v as LedgerEntryType)}>
                  <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>{ENTRY_OPTIONS.map((o) => <SelectItem key={o.value} value={o.value}>{t(o.label)}</SelectItem>)}</SelectContent>
                </Select>
                <p className="text-[11px] text-muted-foreground">{ENTRY_OPTIONS.find((o) => o.value === entryType)?.help}</p>
              </div>
              {entryType === "payment" && (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t("Payment method")}</Label>
                    <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>{PAYMENT_METHODS.map((method) => <SelectItem key={method.value} value={method.value}>{t(method.label)}</SelectItem>)}</SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">{t("Receipt / reference no.")}</Label>
                    <Input value={reference} onChange={(e) => setReference(e.target.value)} className="h-9 text-sm" placeholder={t("e.g. RCT-00123 or M-Pesa code")} />
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Amount (KSh)")}</Label>
                <Input type="number" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className="h-9 text-sm" placeholder="0" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Date")}</Label>
                <Input type="date" value={entryDate} onChange={(e) => setEntryDate(e.target.value)} className="h-9 text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Year")}</Label>
                  <Input value={year} onChange={(e) => setYear(e.target.value)} className="h-9 text-sm" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">{t("Term")}</Label>
                  <Select value={term} onValueChange={setTerm}>
                    <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>{TERMS.map((item) => <SelectItem key={item.value} value={item.value}>{t(item.label)}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Description")}</Label>
                <Input value={description} onChange={(e) => setDescription(e.target.value)} className="h-9 text-sm" placeholder={t("e.g. Lost textbook, Trip contribution")} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Reason (recorded with your name)")}</Label>
                <Textarea value={reason} onChange={(e) => setReason(e.target.value)} className="text-sm min-h-[38px]" rows={1} placeholder={t("Why this adjustment is being made")} />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setShowForm(false)}>{t("Cancel")}</Button>
              <Button size="sm" className="h-8 text-xs" onClick={handleSubmit} disabled={addEntry.isPending || !Number(amount)}>
                {addEntry.isPending && <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />}  {t("Save entry")}
              </Button>
            </div>
          </CardContent>
        )}
        <CardContent className="pt-0">
          <div ref={statementRef}>
            <div className="mb-3">
              <p className="text-sm font-semibold">{learnerName}</p>
              <p className="text-xs text-muted-foreground">
                {admissionNumber ? `Adm No: ${admissionNumber}` : ""}  {t("· Statement of fees")}
              </p>
            </div>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-xs">{t("Date")}</TableHead>
                    <TableHead className="text-xs">{t("Description")}</TableHead>
                    <TableHead className="text-xs">{t("Type")}</TableHead>
                    <TableHead className="text-xs">{t("Period")}</TableHead>
                    <TableHead className="text-xs text-right">{t("Charge")}</TableHead>
                    <TableHead className="text-xs text-right">{t("Credit")}</TableHead>
                    <TableHead className="text-xs text-right">{t("Balance")}</TableHead>
                    <TableHead className="text-xs">{t("Created by")}</TableHead>
                    <TableHead className="text-xs w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {loading ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center py-8">
                        <Loader2 className="h-4 w-4 animate-spin mx-auto text-muted-foreground" />
                      </TableCell>
                    </TableRow>
                  ) : entries.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={9} className="text-center text-sm text-muted-foreground py-6">

                        {t("No entries on this learner's fee account yet.")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    [...entries].reverse().map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="text-sm whitespace-nowrap">
                          {new Date(e.entry_date).toLocaleDateString()}
                        </TableCell>
                        <TableCell className="text-sm">
                          {e.description}
                          {e.reason && <span className="block text-[11px] text-muted-foreground">{e.reason}</span>}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`text-[11px] rounded-md ${TYPE_STYLES[e.entry_type] || ""}`}>
                            {typeLabel(e.entry_type)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          {e.academic_year || "—"} {e.term ? `· ${termLabel(e.term)}` : ""}
                          {e.grade_name ? ` · ${e.grade_name}` : ""}
                        </TableCell>
                        <TableCell className="text-sm text-right">
                          {e.charge ? formatCurrency(e.charge) : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-right text-emerald-700">
                          {e.credit ? formatCurrency(e.credit) : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-right font-semibold">
                          {formatCurrency(e.running_balance)}
                        </TableCell>
                        <TableCell className="text-sm whitespace-nowrap">
                          <span>{e.created_by_name || "System generated"}</span>
                          {e.edited_by_name && (
                            <span className="block text-[11px] text-muted-foreground">{t("Edited by")} {e.edited_by_name}</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          {e.entry_type === "payment" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-foreground print:hidden"
                              onClick={() => openEdit(e)}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {(e.source === "manual" || e.source === "fee_transaction") && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-muted-foreground hover:text-red-700 print:hidden"
                              aria-label={t("Delete account entry")}
                              title={t("Delete account entry")}
                              disabled={deleteEntry.isPending}
                              onClick={() => {
                                if (
                                  confirm(
                                    e.entry_type === "payment"
                                      ? "Delete this payment from the learner's fee account?"
                                      : "Remove this manual adjustment from the learner's fee account?"
                                  )
                                ) {
                                  deleteEntry.mutate(e);
                                }
                              }}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </CardContent>
      </Card>}

      {/* Edit payment */}
      <Dialog open={!!editEntry} onOpenChange={(o) => !o && setEditEntry(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base">{t("Edit payment")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Amount (KSh)")}</Label>
                <Input
                  type="number"
                  min={0}
                  value={editAmount}
                  onChange={(e) => setEditAmount(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">{t("Date")}</Label>
                <Input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("Payment method")}</Label>
              <Select value={editMethod} onValueChange={setEditMethod}>
                <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((m) => (
                    <SelectItem key={m.value} value={m.value} className="text-sm">{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">{t("Receipt / reference no.")}</Label>
              <Input
                value={editReference}
                onChange={(e) => setEditReference(e.target.value)}
                className="h-9 text-sm"
                placeholder={t("e.g. RCT-00123 or M-Pesa code")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setEditEntry(null)}>

              {t("Cancel")}
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={submitEdit}
              disabled={updatePayment.isPending || !Number(editAmount)}
            >
              {updatePayment.isPending && <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />}

              {t("Save changes")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
