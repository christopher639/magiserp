import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { Loader2, Download } from "lucide-react";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { format } from "date-fns";
import { useLanguage } from "@/contexts/LanguageContext";

interface RecordPaymentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoice?: any;
  onSuccess?: () => void;
}

export function RecordPaymentDialog({ open, onOpenChange, invoice, onSuccess }: RecordPaymentDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { currentPeriod } = useAcademicPeriods();
  const { schoolInfo } = useSchoolInfo();
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [learner, setLearner] = useState<any>(null);
  const [feeStructures, setFeeStructures] = useState<any[]>([]);
  const [lastPayment, setLastPayment] = useState<any>(null);
  const [balanceInfo, setBalanceInfo] = useState<{
    currentTermBalance: number;
    currentYearBalance: number;
    totalBalance: number;
  } | null>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  
  const [formData, setFormData] = useState({
    admission_number: "",
    fee_structure_id: "",
    amount_paid: "",
    payment_method: "cash",
    receipt_number: "",
    payment_date: new Date().toISOString().split('T')[0],
    notes: "",
  });

  const handlePrint = () => {
    const printContent = receiptRef.current;
    if (!printContent || !lastPayment) return;

    const printWindow = window.open("", "_blank");
    if (!printWindow) return;

    printWindow.document.write(`
      <html>
        <head>
          <title>Receipt ${lastPayment.receipt_number}</title>
          <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
          <style>
            body {
              font-family: Poppins, sans-serif;
              font-size: 16px;
              margin: 0;
              padding: 0;
            }
            body * {
              font-family: inherit !important;
              font-size: inherit !important;
            }
            @media print {
              body { margin: 0; }
            }
          </style>
        </head>
        <body>
          ${printContent.innerHTML}
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();
    setTimeout(() => {
      printWindow.print();
      printWindow.close();
    }, 250);
  };

  useEffect(() => {
    if (open) {
      fetchFeeStructures();
      generateReceiptNumber();
      
      // If invoice is passed, auto-fill the admission number and verify learner
      if (invoice?.learner?.admission_number) {
        setFormData(prev => ({ 
          ...prev, 
          admission_number: invoice.learner.admission_number 
        }));
        verifyLearnerByData(invoice.learner);
      }
    }
  }, [open, invoice]);

  const generateReceiptNumber = async () => {
    const year = new Date().getFullYear();
    const { count } = await azureApi
      .from("fee_payments")
      .select("*", { count: "exact", head: true });
    
    const nextNumber = (count || 0) + 1;
    const receiptNumber = `RCT-${year}-${String(nextNumber).padStart(6, "0")}`;
    setFormData(prev => ({ ...prev, receipt_number: receiptNumber }));
  };

  // Auto-fill fee structure based on current academic period and boarding status when learner is verified
  useEffect(() => {
    if (learner && currentPeriod && feeStructures.length > 0) {
      // Filter structures matching grade, year, term
      const candidateStructures = feeStructures.filter(
        fs => fs.grade_id === learner.current_grade?.id && 
             fs.academic_year === currentPeriod.academic_year &&
             fs.term === currentPeriod.term
      );
      
      // Find best match: exact boarding_status match first, then null (general)
      let matchingStructure = candidateStructures.find(
        fs => fs.boarding_status === learner.boarding_status
      );
      if (!matchingStructure) {
        matchingStructure = candidateStructures.find(fs => fs.boarding_status === null);
      }
      if (!matchingStructure && candidateStructures.length > 0) {
        matchingStructure = candidateStructures[0];
      }
      
      if (matchingStructure) {
        setFormData(prev => ({ ...prev, fee_structure_id: matchingStructure.id }));
      }
    }
  }, [learner, currentPeriod, feeStructures]);

  const fetchFeeStructures = async () => {
    try {
      const { data, error } = await azureApi
        .from("fee_structures")
        .select("*, grade:grades(name)")
        .order("academic_year", { ascending: false });

      if (error) throw error;
      setFeeStructures(data || []);
    } catch (error: any) {
      console.error("Error fetching fee structures:", error);
    }
  };

  // Set learner directly from invoice data without API call
  const verifyLearnerByData = (learnerData: any) => {
    if (learnerData) {
      setLearner({
        ...learnerData,
        current_grade: learnerData.current_grade || { id: null, name: "N/A" }
      });
    }
  };

  const verifyLearner = async (admissionNumber: string) => {
    if (!admissionNumber.trim()) {
      setLearner(null);
      return;
    }

    setVerifying(true);
    try {
      const { data, error } = await azureApi
        .from("learners")
        .select("*, current_grade:grades(id, name)")
        .eq("admission_number", admissionNumber.trim())
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setLearner(data);
      } else {
        setLearner(null);
        toast({
          title: t("Learner Not Found"),
          description: t("No learner found with this admission number"),
          variant: "destructive",
        });
      }
    } catch (error: any) {
      console.error("Error verifying learner:", error);
      toast({
        title: t("Error"),
        description: t("Failed to verify learner"),
        variant: "destructive",
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!learner) {
      toast({
        title: t("Invalid Learner"),
        description: t("Please enter a valid admission number"),
        variant: "destructive",
      });
      return;
    }

    if (!formData.fee_structure_id || !formData.amount_paid) {
      toast({
        title: t("Missing Information"),
        description: t("Please fill in all required fields"),
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const { data: authData } = await azureApi.auth.getUser();
      const { data, error } = await (azureApi as any)
        .from("fee_payments")
        .insert([{
          learner_id: learner.id,
          fee_structure_id: formData.fee_structure_id,
          amount_paid: parseFloat(formData.amount_paid),
          payment_method: formData.payment_method,
          receipt_number: formData.receipt_number,
          payment_date: formData.payment_date,
          notes: `${formData.notes || ""}${authData.user?.id ? `${formData.notes ? "\n" : ""}[recorded_by:${authData.user.id}]` : ""}` || null,
          status: "paid",
          created_by: authData.user?.id || null,
        }])
        .select(`
          *,
          learner:learners(
            admission_number,
            first_name,
            last_name,
            current_grade:grades(name)
          ),
          fee_structure:fee_structures(
            grade:grades(name),
            term,
            academic_year
          )
        `)
        .single();

      if (error) throw error;

      setLastPayment(data);

      // Calculate balances after payment
      if (learner && currentPeriod) {
        const { data: invoices } = await azureApi
          .from("student_invoices")
          .select("*, discount_amount")
          .eq("learner_id", learner.id)
          .neq("status", "cancelled");

        const { data: transactions } = await azureApi
          .from("fee_transactions")
          .select("*, invoice:student_invoices(academic_year, term)")
          .eq("learner_id", learner.id);

        const { data: feePaymentsData } = await azureApi
          .from("fee_payments")
          .select("*, fee_structure:fee_structures(academic_year, term)")
          .eq("learner_id", learner.id);

        const totalInvoiced = invoices?.reduce((sum, inv) => sum + Number(inv.total_amount) - Number(inv.discount_amount || 0), 0) || 0;
        const totalPaidTransactions = transactions?.reduce((sum, t) => sum + Number(t.amount_paid), 0) || 0;
        const totalPaidFeePayments = feePaymentsData?.reduce((sum, p) => sum + Number(p.amount_paid), 0) || 0;
        const totalPaid = totalPaidTransactions + totalPaidFeePayments;

        // Current term
        const currentTermInvoices = invoices?.filter(inv => 
          inv.academic_year === currentPeriod.academic_year && inv.term === currentPeriod.term
        ) || [];
        const currentTermFees = currentTermInvoices.reduce((sum, inv) => sum + Number(inv.total_amount) - Number(inv.discount_amount || 0), 0);
        const currentTermTransPaid = transactions?.filter(t => 
          t.invoice?.academic_year === currentPeriod.academic_year && t.invoice?.term === currentPeriod.term
        ).reduce((sum, t) => sum + Number(t.amount_paid), 0) || 0;
        const currentTermFeesPaid = feePaymentsData?.filter(p => 
          p.fee_structure?.academic_year === currentPeriod.academic_year && p.fee_structure?.term === currentPeriod.term
        ).reduce((sum, p) => sum + Number(p.amount_paid), 0) || 0;
        const currentTermBalance = currentTermFees - currentTermTransPaid - currentTermFeesPaid;

        // Current year
        const currentYearInvoices = invoices?.filter(inv => inv.academic_year === currentPeriod.academic_year) || [];
        const currentYearFees = currentYearInvoices.reduce((sum, inv) => sum + Number(inv.total_amount) - Number(inv.discount_amount || 0), 0);
        const currentYearTransPaid = transactions?.filter(t => 
          t.invoice?.academic_year === currentPeriod.academic_year
        ).reduce((sum, t) => sum + Number(t.amount_paid), 0) || 0;
        const currentYearFeesPaid = feePaymentsData?.filter(p => 
          p.fee_structure?.academic_year === currentPeriod.academic_year
        ).reduce((sum, p) => sum + Number(p.amount_paid), 0) || 0;
        const currentYearBalance = currentYearFees - currentYearTransPaid - currentYearFeesPaid;

        setBalanceInfo({
          currentTermBalance,
          currentYearBalance,
          totalBalance: totalInvoiced - totalPaid,
        });
      }

      toast({
        title: t("Success"),
        description: t("Payment recorded successfully. You can now download the receipt."),
      });

      onSuccess?.();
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

  const handleClose = () => {
    setFormData({
      admission_number: "",
      fee_structure_id: "",
      amount_paid: "",
      payment_method: "cash",
      receipt_number: "",
      payment_date: new Date().toISOString().split('T')[0],
      notes: "",
    });
    setLearner(null);
    setLastPayment(null);
    setBalanceInfo(null);
    onOpenChange(false);
  };

  return (
    <>
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("Record Fee Payment")}</DialogTitle>
          </DialogHeader>

          {lastPayment ? (
            <div className="space-y-4">
              <div className="text-center py-6 bg-green-50 rounded-lg border-2 border-green-200">
                <h3 className="text-xl font-bold text-green-700 mb-2">{t("Payment Recorded Successfully!")}</h3>
                <p className="text-green-600">{t("Receipt Number:")} {lastPayment.receipt_number}</p>
              </div>
              <div className="flex gap-3">
                <Button onClick={handlePrint} className="flex-1 gap-2">
                  <Download className="h-4 w-4" />

                  {t("Download Receipt")}
                </Button>
                <Button onClick={handleClose} variant="outline" className="flex-1">

                  {t("Close")}
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="admission_number">{t("Admission Number *")}</Label>
                <div className="relative">
                  <Input
                    id="admission_number"
                    value={formData.admission_number}
                    onChange={(e) => setFormData({ ...formData, admission_number: e.target.value })}
                    onBlur={(e) => verifyLearner(e.target.value)}
                    placeholder={t("Enter admission number")}
                    required
                    disabled={verifying}
                  />
                  {verifying && (
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                      <Loader2 className="h-5 w-5 animate-spin text-primary" />
                      <span className="text-sm text-muted-foreground">{t("Searching...")}</span>
                    </div>
                  )}
                </div>
                {learner && (
                  <div className="p-4 bg-green-50 border-2 border-green-200 rounded-md dark:bg-green-950 dark:border-green-800">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="h-2 w-2 bg-green-500 rounded-full animate-pulse"></div>
                      <p className="font-semibold text-green-700 dark:text-green-300">{t("Learner Found")}</p>
                    </div>
                    <p className="font-medium text-lg">{learner.first_name} {learner.last_name}</p>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span>{t("Grade:")} {learner.current_grade?.name || "N/A"}</span>
                      {learner.boarding_status && (
                        <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                          learner.boarding_status === 'boarder' 
                            ? 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300' 
                            : 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300'
                        }`}>
                          {learner.boarding_status === 'boarder' ? 'Boarder' : 'Day Scholar'}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

          {/* Show relevant fee structures for the learner's grade and current academic year */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="fee_structure_id">{t("Fee Structure *")}</Label>
              <Select
                value={formData.fee_structure_id}
                onValueChange={(value) => setFormData({ ...formData, fee_structure_id: value })}
                required
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select fee structure")} />
                </SelectTrigger>
                <SelectContent>
                  {feeStructures
                    .filter(structure => {
                      // Filter by learner's grade and current academic year
                      if (learner?.current_grade?.id && currentPeriod?.academic_year) {
                        const matchesGradeAndYear = structure.grade_id === learner.current_grade.id && 
                               structure.academic_year === currentPeriod.academic_year;
                        // Also filter by boarding status if learner has one
                        if (learner.boarding_status && matchesGradeAndYear) {
                          // Show structures matching exact boarding_status OR general (null)
                          return structure.boarding_status === learner.boarding_status || 
                                 structure.boarding_status === null;
                        }
                        return matchesGradeAndYear;
                      }
                      return true; // Show all if no learner selected
                    })
                    .sort((a, b) => {
                      // Sort by term order first
                      const termOrder = { term_1: 1, term_2: 2, term_3: 3 };
                      const termDiff = (termOrder[a.term as keyof typeof termOrder] || 0) - (termOrder[b.term as keyof typeof termOrder] || 0);
                      if (termDiff !== 0) return termDiff;
                      
                      // Then prioritize exact boarding_status match over null
                      if (learner?.boarding_status) {
                        if (a.boarding_status === learner.boarding_status && b.boarding_status !== learner.boarding_status) return -1;
                        if (b.boarding_status === learner.boarding_status && a.boarding_status !== learner.boarding_status) return 1;
                      }
                      return 0;
                    })
                    .map((structure) => {
                      const boardingLabel = structure.boarding_status 
                        ? ` - ${structure.boarding_status === 'boarder' ? 'Boarder' : 'Day Scholar'}`
                        : ' - General';
                      return (
                        <SelectItem key={structure.id} value={structure.id}>
                          {structure.grade?.name} - {structure.term.replace('_', ' ').toUpperCase()} {structure.academic_year}{boardingLabel}  {t("(KES")} {Number(structure.amount).toLocaleString()})
                        </SelectItem>
                      );
                    })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="amount_paid">{t("Amount Paid (KES) *")}</Label>
              <Input
                id="amount_paid"
                type="number"
                min="0"
                step="0.01"
                value={formData.amount_paid}
                onChange={(e) => setFormData({ ...formData, amount_paid: e.target.value })}
                placeholder="0.00"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="payment_method">{t("Payment Method")}</Label>
              <Select
                value={formData.payment_method}
                onValueChange={(value) => setFormData({ ...formData, payment_method: value })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cash">{t("Cash")}</SelectItem>
                  <SelectItem value="mpesa">{t("M-Pesa")}</SelectItem>
                  <SelectItem value="bank_transfer">{t("Bank Transfer")}</SelectItem>
                  <SelectItem value="cheque">{t("Cheque")}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="receipt_number">{t("Receipt Number *")}</Label>
              <Input
                id="receipt_number"
                value={formData.receipt_number}
                onChange={(e) => setFormData({ ...formData, receipt_number: e.target.value })}
                placeholder={t("Auto-generated")}
                disabled
                className="bg-muted"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="payment_date">{t("Payment Date *")}</Label>
            <Input
              id="payment_date"
              type="date"
              value={formData.payment_date}
              onChange={(e) => setFormData({ ...formData, payment_date: e.target.value })}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">{t("Notes")}</Label>
            <Textarea
              id="notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              placeholder={t("Additional notes (optional)")}
              rows={3}
            />
          </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={handleClose}>

                  {t("Cancel")}
                </Button>
                <Button type="submit" disabled={loading || !learner}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}

                  {t("Record Payment")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Hidden receipt for printing */}
      <div style={{ display: "none" }}>
        {lastPayment && (
          <div ref={receiptRef}>
            <div style={{ backgroundColor: "white", padding: "48px", maxWidth: "1000px", margin: "0 auto", fontFamily: "Poppins, sans-serif" }}>
              {/* Header */}
              <div style={{ textAlign: "center", borderBottom: "4px solid #1f2937", paddingBottom: "24px", marginBottom: "32px" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: "16px", marginBottom: "16px" }}>
                  {schoolInfo?.logo_url && (
                    <img src={schoolInfo.logo_url} alt={t("School Logo")} style={{ height: "80px", width: "80px", objectFit: "contain" }} />
                  )}
                  <div>
                    <h1 style={{ fontSize: "28px", fontWeight: "bold", color: "#111827", textTransform: "uppercase", letterSpacing: "1px", margin: "0" }}>
                      {schoolInfo?.school_name || "School Name"}
                    </h1>
                    {schoolInfo?.motto && (
                      <p style={{ fontSize: "14px", color: "#6b7280", fontStyle: "italic", marginTop: "4px" }}>{schoolInfo.motto}</p>
                    )}
                  </div>
                </div>
                {schoolInfo?.address && <p style={{ fontSize: "14px", color: "#6b7280", margin: "4px 0" }}>{schoolInfo.address}</p>}
                {(schoolInfo?.phone || schoolInfo?.email) && (
                  <p style={{ fontSize: "14px", color: "#6b7280", margin: "4px 0" }}>
                    {schoolInfo.phone && `Tel: ${schoolInfo.phone}`}
                    {schoolInfo.phone && schoolInfo.email && " | "}
                    {schoolInfo.email && `Email: ${schoolInfo.email}`}
                  </p>
                )}
              </div>

              {/* Receipt Title */}
              <div style={{ textAlign: "center", marginBottom: "32px" }}>
                <h2 style={{ fontSize: "24px", fontWeight: "bold", color: "#111827", textTransform: "uppercase", letterSpacing: "1px", backgroundColor: "#f3f4f6", padding: "12px", margin: "0" }}>

                  {t("FEE PAYMENT RECEIPT")}
                </h2>
              </div>

              {/* Receipt Details */}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px", marginBottom: "32px", fontSize: "14px" }}>
                <div>
                  <p style={{ fontWeight: "600", color: "#374151", marginBottom: "4px" }}>{t("Receipt No:")}</p>
                  <p style={{ fontSize: "18px", fontWeight: "bold", color: "#111827", margin: "0" }}>{lastPayment.receipt_number}</p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p style={{ fontWeight: "600", color: "#374151", marginBottom: "4px" }}>{t("Date:")}</p>
                  <p style={{ fontSize: "18px", fontWeight: "bold", color: "#111827", margin: "0" }}>
                    {format(new Date(lastPayment.payment_date), "dd MMM yyyy")}
                  </p>
                </div>
              </div>

              {/* Learner Information */}
              <div style={{ border: "2px solid #d1d5db", borderRadius: "8px", padding: "24px", marginBottom: "32px", backgroundColor: "#f9fafb" }}>
                <h3 style={{ fontWeight: "bold", color: "#111827", marginBottom: "16px", fontSize: "18px", textTransform: "uppercase", margin: "0 0 16px 0" }}>{t("Learner Details")}</h3>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px", fontSize: "14px" }}>
                  <div>
                    <p style={{ color: "#6b7280", marginBottom: "4px", margin: "0 0 4px 0" }}>{t("Name:")}</p>
                    <p style={{ fontWeight: "600", color: "#111827", fontSize: "16px", margin: "0" }}>
                      {lastPayment.learner.first_name} {lastPayment.learner.last_name}
                    </p>
                  </div>
                  <div>
                    <p style={{ color: "#6b7280", marginBottom: "4px", margin: "0 0 4px 0" }}>{t("Admission Number:")}</p>
                    <p style={{ fontWeight: "600", color: "#111827", fontSize: "16px", margin: "0" }}>{lastPayment.learner.admission_number}</p>
                  </div>
                  <div>
                    <p style={{ color: "#6b7280", marginBottom: "4px", margin: "0 0 4px 0" }}>{t("Grade:")}</p>
                    <p style={{ fontWeight: "600", color: "#111827", fontSize: "16px", margin: "0" }}>
                      {lastPayment.learner.current_grade?.name || lastPayment.fee_structure?.grade?.name || "N/A"}
                    </p>
                  </div>
                  {lastPayment.fee_structure && (
                    <div>
                      <p style={{ color: "#6b7280", marginBottom: "4px", margin: "0 0 4px 0" }}>{t("Academic Period:")}</p>
                      <p style={{ fontWeight: "600", color: "#111827", fontSize: "16px", margin: "0" }}>
                        {lastPayment.fee_structure.term.replace('_', ' ')} - {lastPayment.fee_structure.academic_year}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Information */}
              <div style={{ border: "2px solid #d1d5db", borderRadius: "8px", overflow: "hidden", marginBottom: "32px" }}>
                <div style={{ backgroundColor: "#1f2937", color: "white", padding: "12px 24px" }}>
                  <h3 style={{ fontWeight: "bold", fontSize: "18px", textTransform: "uppercase", margin: "0" }}>{t("Payment Details")}</h3>
                </div>
                <div style={{ padding: "24px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 0", borderBottom: "1px solid #e5e7eb" }}>
                    <span style={{ color: "#374151", fontWeight: "600" }}>{t("Payment Method:")}</span>
                    <span style={{ fontWeight: "bold", color: "#111827", textTransform: "uppercase" }}>{lastPayment.payment_method.replace('_', ' ')}</span>
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "24px 16px", backgroundColor: "#f9fafb", marginTop: "16px", borderRadius: "4px" }}>
                    <span style={{ fontSize: "20px", fontWeight: "bold", color: "#111827" }}>{t("Amount Paid:")}</span>
                    <span style={{ fontSize: "28px", fontWeight: "bold", color: "#16a34a" }}>

                      {t("KES")} {lastPayment.amount_paid.toLocaleString('en-KE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                  </div>
                  {lastPayment.notes && (
                    <div style={{ marginTop: "16px", paddingTop: "16px", borderTop: "1px solid #e5e7eb" }}>
                      <p style={{ color: "#6b7280", fontSize: "14px", marginBottom: "4px", margin: "0 0 4px 0" }}>{t("Notes:")}</p>
                      <p style={{ color: "#111827", margin: "0" }}>{lastPayment.notes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Balance Summary */}
              {balanceInfo && (
                <div style={{ border: "2px solid #d1d5db", borderRadius: "8px", overflow: "hidden", marginBottom: "32px" }}>
                  <div style={{ backgroundColor: "#374151", color: "white", padding: "12px 24px" }}>
                    <h3 style={{ fontWeight: "bold", fontSize: "18px", textTransform: "uppercase", margin: "0" }}>{t("Balance Summary")}</h3>
                  </div>
                  <div style={{ padding: "24px" }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: "16px" }}>
                      <div style={{ textAlign: "center", padding: "16px", backgroundColor: "#f9fafb", borderRadius: "8px" }}>
                        <p style={{ color: "#6b7280", fontSize: "12px", margin: "0 0 8px 0", textTransform: "uppercase" }}>{t("Current Term Balance")}</p>
                        <p style={{ fontSize: "18px", fontWeight: "bold", color: balanceInfo.currentTermBalance > 0 ? "#dc2626" : "#16a34a", margin: "0" }}>

                          {t("KES")} {balanceInfo.currentTermBalance.toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                      <div style={{ textAlign: "center", padding: "16px", backgroundColor: "#f9fafb", borderRadius: "8px" }}>
                        <p style={{ color: "#6b7280", fontSize: "12px", margin: "0 0 8px 0", textTransform: "uppercase" }}>{t("Current Year Balance")}</p>
                        <p style={{ fontSize: "18px", fontWeight: "bold", color: balanceInfo.currentYearBalance > 0 ? "#dc2626" : "#16a34a", margin: "0" }}>

                          {t("KES")} {balanceInfo.currentYearBalance.toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                      <div style={{ textAlign: "center", padding: "16px", backgroundColor: "#f9fafb", borderRadius: "8px" }}>
                        <p style={{ color: "#6b7280", fontSize: "12px", margin: "0 0 8px 0", textTransform: "uppercase" }}>{t("Total Balance")}</p>
                        <p style={{ fontSize: "18px", fontWeight: "bold", color: balanceInfo.totalBalance > 0 ? "#dc2626" : "#16a34a", margin: "0" }}>

                          {t("KES")} {balanceInfo.totalBalance.toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Footer */}
              <div style={{ marginTop: "48px", paddingTop: "24px", borderTop: "2px solid #d1d5db" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "32px" }}>
                  <div>
                    <div style={{ borderTop: "2px solid #6b7280", paddingTop: "8px", marginTop: "48px" }}>
                      <p style={{ fontSize: "14px", fontWeight: "600", color: "#374151", margin: "0" }}>{t("Received By")}</p>
                    </div>
                  </div>
                  <div>
                    <div style={{ borderTop: "2px solid #6b7280", paddingTop: "8px", marginTop: "48px" }}>
                      <p style={{ fontSize: "14px", fontWeight: "600", color: "#374151", margin: "0" }}>{t("Authorized Signature")}</p>
                    </div>
                  </div>
                </div>
                
                <div style={{ marginTop: "32px", textAlign: "center", fontSize: "12px", color: "#6b7280", borderTop: "1px solid #e5e7eb", paddingTop: "16px" }}>
                  <p style={{ fontWeight: "600", margin: "0 0 4px 0" }}>{t("This is an official receipt for fee payment")}</p>
                  <p style={{ marginTop: "4px", margin: "4px 0" }}>{t("Please keep this receipt for your records")}</p>
                  {schoolInfo?.bank_name && (
                    <p style={{ marginTop: "8px", margin: "8px 0 0 0" }}>

                      {t("Bank:")} {schoolInfo.bank_name}  {t("| Account:")} {schoolInfo.bank_account_number}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
