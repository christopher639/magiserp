import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Download, FileText, Table2, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { formatCurrency } from "@/lib/currency";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useLanguage } from "@/contexts/LanguageContext";

interface Learner {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  boarding_status: string;
  assessment_number?: string;
  birth_certificate_number?: string;
  pickup_point?: string;
  has_transport?: boolean;
  transport_mode?: string;
  transport_route_id?: string;
  transport_route?: { name: string };
  religion?: string;
  is_staff_child?: boolean;
  house_id?: string;
  house?: { name: string };
  current_grade?: { name: string };
  current_grade_id?: string;
  current_stream?: { name: string };
  parent?: { first_name: string; last_name: string; phone: string; email?: string };
  status?: string;
}

interface LearnerFeeData {
  totalFees: number;
  totalPaid: number;
  totalBalance: number;
  currentTermBalance: number;
  currentYearBalance: number;
  otherPaymentsTotal: number;
}

interface ExportLearnersDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learners: Learner[];
  gradeName?: string;
  streamName?: string;
}

const EXPORT_FIELDS = [
  { key: "admission_number", label: "Admission Number", default: true, category: "basic" },
  { key: "name", label: "Full Name", default: true, category: "basic" },
  { key: "date_of_birth", label: "Date of Birth", default: true, category: "basic" },
  { key: "gender", label: "Gender", default: true, category: "basic" },
  { key: "grade", label: "Grade", default: true, category: "basic" },
  { key: "stream", label: "Stream", default: true, category: "basic" },
  { key: "boarding_status", label: "Boarding Status", default: true, category: "basic" },
  { key: "assessment_number", label: "Assessment Number", default: false, category: "basic" },
  { key: "birth_certificate_number", label: "Birth Certificate Number", default: false, category: "basic" },
  { key: "religion", label: "Religion", default: false, category: "basic" },
  { key: "is_staff_child", label: "Staff Child", default: false, category: "basic" },
  { key: "house", label: "House", default: false, category: "basic" },
  { key: "transport_mode", label: "Transport Mode", default: false, category: "transport" },
  { key: "transport_route", label: "Route", default: false, category: "transport" },
  { key: "pickup_point", label: "Pickup Point", default: false, category: "transport" },
  { key: "has_transport", label: "Has Transport", default: false, category: "transport" },
  { key: "parent_name", label: "Parent Name", default: false, category: "parent" },
  { key: "parent_phone", label: "Parent Phone", default: false, category: "parent" },
  { key: "parent_email", label: "Parent Email", default: false, category: "parent" },
  { key: "status", label: "Status", default: false, category: "basic" },
  // Financial fields
  { key: "other_payments", label: "Other Payments", default: false, category: "finance" },
  { key: "total_fees", label: "Total Fees", default: false, category: "finance" },
  { key: "total_paid", label: "Total Amount Paid", default: false, category: "finance" },
  { key: "current_term_balance", label: "Current Term Balance", default: false, category: "finance" },
  { key: "current_year_balance", label: "Current Year Balance", default: false, category: "finance" },
  { key: "total_balance", label: "Total Outstanding Balance", default: false, category: "finance" },
];

export function ExportLearnersDialog({ open, onOpenChange, learners, gradeName, streamName }: ExportLearnersDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { currentPeriod } = useAcademicPeriods();
  const [exportFormat, setExportFormat] = useState<"csv" | "pdf">("csv");
  const [selectedFields, setSelectedFields] = useState<string[]>(
    EXPORT_FIELDS.filter(f => f.default).map(f => f.key)
  );
  const [exporting, setExporting] = useState(false);
  const [feeDataMap, setFeeDataMap] = useState<Record<string, LearnerFeeData>>({});
  const [loadingFees, setLoadingFees] = useState(false);

  // Check if any financial fields are selected
  const hasFinancialFields = selectedFields.some(key => 
    ["other_payments", "total_fees", "total_paid", "current_term_balance", "current_year_balance", "total_balance"].includes(key)
  );

  // Fetch fee data when financial fields are selected
  useEffect(() => {
    const fetchFeeData = async () => {
      if (!hasFinancialFields || !currentPeriod || learners.length === 0) return;

      setLoadingFees(true);
      try {
        const feeData: Record<string, LearnerFeeData> = {};

        await Promise.all(
          learners.map(async (learner) => {
            // Fetch all invoices for this learner
            const { data: invoices } = await azureApi
              .from("student_invoices")
              .select("id, total_amount, discount_amount, balance_due, amount_paid, academic_year, term")
              .eq("learner_id", learner.id)
              .neq("status", "cancelled");

            // Fetch all transactions
            const { data: transactions } = await azureApi
              .from("fee_transactions")
              .select("amount_paid")
              .eq("learner_id", learner.id);

            // Fetch fee_payments as well
            const { data: feePayments } = await azureApi
              .from("fee_payments")
              .select("amount_paid")
              .eq("learner_id", learner.id);

            // Calculate totals from invoices
            const totalFees = invoices?.reduce((sum, inv) => sum + Number(inv.total_amount || 0), 0) || 0;
            
            // Total paid from both sources
            const totalFromTransactions = transactions?.reduce((sum, t) => sum + Number(t.amount_paid || 0), 0) || 0;
            const totalFromFeePayments = feePayments?.reduce((sum, p) => sum + Number(p.amount_paid || 0), 0) || 0;
            const totalPaid = totalFromTransactions + totalFromFeePayments;
            
            // Total balance from all invoices
            const totalBalance = invoices?.reduce((sum, inv) => sum + Number(inv.balance_due || 0), 0) || 0;

            // Current term balance
            const currentTermInvoice = invoices?.find(
              inv => inv.academic_year === currentPeriod.academic_year && inv.term === currentPeriod.term
            );
            const currentTermBalance = currentTermInvoice ? Number(currentTermInvoice.balance_due || 0) : 0;

            // Current year balance (all terms in current year)
            const currentYearInvoices = invoices?.filter(
              inv => inv.academic_year === currentPeriod.academic_year
            ) || [];
            const currentYearBalance = currentYearInvoices.reduce(
              (sum, inv) => sum + Number(inv.balance_due || 0), 0
            );

            // Fetch other payments categories assigned to learner
            const { data: otherPayments } = await azureApi
              .from("learner_other_payments")
              .select(`
                custom_amount,
                category:other_payment_categories(amount, is_active)
              `)
              .eq("learner_id", learner.id)
              .eq("academic_year", currentPeriod.academic_year);

            const otherPaymentsTotal = otherPayments?.reduce((sum, op) => {
              if (op.category?.is_active) {
                return sum + Number(op.custom_amount || op.category?.amount || 0);
              }
              return sum;
            }, 0) || 0;

            feeData[learner.id] = {
              totalFees,
              totalPaid,
              totalBalance,
              currentTermBalance,
              currentYearBalance,
              otherPaymentsTotal,
            };
          })
        );

        setFeeDataMap(feeData);
      } catch (error) {
        console.error("Error fetching fee data:", error);
      } finally {
        setLoadingFees(false);
      }
    };

    fetchFeeData();
  }, [hasFinancialFields, currentPeriod, learners]);

  const toggleField = (fieldKey: string) => {
    setSelectedFields(prev => 
      prev.includes(fieldKey) 
        ? prev.filter(k => k !== fieldKey)
        : [...prev, fieldKey]
    );
  };

  const selectAll = () => {
    setSelectedFields(EXPORT_FIELDS.map(f => f.key));
  };

  const selectNone = () => {
    setSelectedFields([]);
  };

  const getFieldValue = (learner: Learner, fieldKey: string): string => {
    const feeData = feeDataMap[learner.id];
    
    switch (fieldKey) {
      case "admission_number":
        return learner.admission_number || "";
      case "name":
        return `${learner.first_name} ${learner.last_name}`;
      case "date_of_birth":
        return learner.date_of_birth || "";
      case "gender":
        return learner.gender ? learner.gender.charAt(0).toUpperCase() + learner.gender.slice(1) : "";
      case "grade":
        return learner.current_grade?.name || "";
      case "stream":
        return learner.current_stream?.name || "";
      case "boarding_status":
        return learner.boarding_status === "boarder" ? "Boarder" : "Day Scholar";
      case "assessment_number":
        return learner.assessment_number || "";
      case "birth_certificate_number":
        return learner.birth_certificate_number || "";
      case "religion":
        return learner.religion || "";
      case "is_staff_child":
        return learner.is_staff_child ? "Yes" : "No";
      case "house":
        return learner.house?.name || "";
      case "transport_mode":
        return learner.transport_mode === "bus" ? "School Bus" : "Walks/Parent";
      case "transport_route":
        return learner.transport_route?.name || "";
      case "pickup_point":
        return learner.pickup_point || "";
      case "has_transport":
        return learner.has_transport ? "Yes" : "No";
      case "parent_name":
        return learner.parent ? `${learner.parent.first_name} ${learner.parent.last_name}` : "";
      case "parent_phone":
        return learner.parent?.phone || "";
      case "parent_email":
        return learner.parent?.email || "";
      case "status":
        return learner.status || "active";
      // Financial fields
      case "other_payments":
        return feeData ? formatCurrency(feeData.otherPaymentsTotal) : "0";
      case "total_fees":
        return feeData ? formatCurrency(feeData.totalFees) : "0";
      case "total_paid":
        return feeData ? formatCurrency(feeData.totalPaid) : "0";
      case "current_term_balance":
        return feeData ? formatCurrency(feeData.currentTermBalance) : "0";
      case "current_year_balance":
        return feeData ? formatCurrency(feeData.currentYearBalance) : "0";
      case "total_balance":
        return feeData ? formatCurrency(feeData.totalBalance) : "0";
      default:
        return "";
    }
  };

  const exportToCSV = () => {
    const headers = selectedFields.map(key => EXPORT_FIELDS.find(f => f.key === key)?.label || key);
    const rows = learners.map(learner => 
      selectedFields.map(key => {
        const value = getFieldValue(learner, key);
        // Escape commas and quotes for CSV
        if (value.includes(",") || value.includes('"')) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      })
    );

    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.join(","))
    ].join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    
    const filename = `learners${gradeName ? `_${gradeName.replace(/\s+/g, "_")}` : ""}${streamName ? `_${streamName.replace(/\s+/g, "_")}` : ""}_${new Date().toISOString().split("T")[0]}.csv`;
    
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const exportToPDF = () => {
    const doc = new jsPDF({
      orientation: selectedFields.length > 6 ? "landscape" : "portrait",
    });

    const title = `Learners List${gradeName ? ` - ${gradeName}` : ""}${streamName ? ` - ${streamName}` : ""}`;
    doc.setFontSize(16);
    doc.text(title, 14, 15);
    
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, 22);
    doc.text(`Total Learners: ${learners.length}`, 14, 27);

    const headers = selectedFields.map(key => EXPORT_FIELDS.find(f => f.key === key)?.label || key);
    const rows = learners.map(learner => 
      selectedFields.map(key => getFieldValue(learner, key))
    );

    autoTable(doc, {
      head: [headers],
      body: rows,
      startY: 32,
      styles: { fontSize: 8 },
      headStyles: { fillColor: [59, 130, 246] },
    });

    const filename = `learners${gradeName ? `_${gradeName.replace(/\s+/g, "_")}` : ""}${streamName ? `_${streamName.replace(/\s+/g, "_")}` : ""}_${new Date().toISOString().split("T")[0]}.pdf`;
    doc.save(filename);
  };

  const handleExport = async () => {
    if (selectedFields.length === 0) {
      toast({
        title: t("No fields selected"),
        description: t("Please select at least one field to export"),
        variant: "destructive",
      });
      return;
    }

    if (hasFinancialFields && loadingFees) {
      toast({
        title: t("Loading fee data"),
        description: t("Please wait while fee data is being loaded"),
      });
      return;
    }

    setExporting(true);
    try {
      if (exportFormat === "csv") {
        exportToCSV();
      } else {
        exportToPDF();
      }
      
      toast({
        title: t("Export successful"),
        description: `Exported ${learners.length} learners to ${exportFormat.toUpperCase()}`,
      });
      onOpenChange(false);
    } catch (error) {
      toast({
        title: t("Export failed"),
        description: t("There was an error exporting the data"),
        variant: "destructive",
      });
    } finally {
      setExporting(false);
    }
  };

  // Group fields by category for better organization
  const basicFields = EXPORT_FIELDS.filter(f => f.category === "basic");
  const transportFields = EXPORT_FIELDS.filter(f => f.category === "transport");
  const parentFields = EXPORT_FIELDS.filter(f => f.category === "parent");
  const financeFields = EXPORT_FIELDS.filter(f => f.category === "finance");

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Export Learners")}</DialogTitle>
          <DialogDescription>

            {t("Select the format and fields to include in the export")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 py-4">
          {/* Export Format */}
          <div className="space-y-3">
            <Label className="text-sm font-medium">{t("Export Format")}</Label>
            <RadioGroup
              value={exportFormat}
              onValueChange={(value) => setExportFormat(value as "csv" | "pdf")}
              className="flex gap-4"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="csv" id="csv" />
                <Label htmlFor="csv" className="flex items-center gap-2 cursor-pointer">
                  <Table2 className="h-4 w-4" />

                  {t("CSV (Excel)")}
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="pdf" id="pdf" />
                <Label htmlFor="pdf" className="flex items-center gap-2 cursor-pointer">
                  <FileText className="h-4 w-4" />

                  {t("PDF Document")}
                </Label>
              </div>
            </RadioGroup>
          </div>

          {/* Field Selection */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">{t("Fields to Export")}</Label>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={selectAll}>

                  {t("Select All")}
                </Button>
                <Button variant="outline" size="sm" onClick={selectNone}>

                  {t("Clear")}
                </Button>
              </div>
            </div>
            
            {/* Basic Info */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-medium uppercase">{t("Basic Information")}</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 border rounded-lg bg-muted/50">
                {basicFields.map((field) => (
                  <div key={field.key} className="flex items-center space-x-2">
                    <Checkbox
                      id={field.key}
                      checked={selectedFields.includes(field.key)}
                      onCheckedChange={() => toggleField(field.key)}
                    />
                    <Label htmlFor={field.key} className="text-sm cursor-pointer">
                      {t(field.label)}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* Transport */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-medium uppercase">{t("Transport")}</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 border rounded-lg bg-muted/50">
                {transportFields.map((field) => (
                  <div key={field.key} className="flex items-center space-x-2">
                    <Checkbox
                      id={field.key}
                      checked={selectedFields.includes(field.key)}
                      onCheckedChange={() => toggleField(field.key)}
                    />
                    <Label htmlFor={field.key} className="text-sm cursor-pointer">
                      {t(field.label)}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* Parent Info */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-medium uppercase">{t("Parent Information")}</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 border rounded-lg bg-muted/50">
                {parentFields.map((field) => (
                  <div key={field.key} className="flex items-center space-x-2">
                    <Checkbox
                      id={field.key}
                      checked={selectedFields.includes(field.key)}
                      onCheckedChange={() => toggleField(field.key)}
                    />
                    <Label htmlFor={field.key} className="text-sm cursor-pointer">
                      {t(field.label)}
                    </Label>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial Info */}
            <div className="space-y-2">
              <Label className="text-xs text-muted-foreground font-medium uppercase">{t("Financial Information")}</Label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 border rounded-lg bg-muted/50">
                {financeFields.map((field) => (
                  <div key={field.key} className="flex items-center space-x-2">
                    <Checkbox
                      id={field.key}
                      checked={selectedFields.includes(field.key)}
                      onCheckedChange={() => toggleField(field.key)}
                    />
                    <Label htmlFor={field.key} className="text-sm cursor-pointer">
                      {t(field.label)}
                    </Label>
                  </div>
                ))}
              </div>
              {hasFinancialFields && loadingFees && (
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />

                  {t("Loading fee data...")}
                </p>
              )}
            </div>
          </div>

          <div className="p-3 bg-muted rounded-lg">
            <p className="text-sm text-muted-foreground">
              <span className="font-medium">{learners.length}</span>  {t("learners will be exported with")}{" "}
              <span className="font-medium">{selectedFields.length}</span>  {t("selected fields")}
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="w-full sm:w-auto">

            {t("Cancel")}
          </Button>
          <Button 
            onClick={handleExport} 
            disabled={exporting || selectedFields.length === 0 || (hasFinancialFields && loadingFees)}
            className="w-full sm:w-auto"
          >
            {exporting ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                {t("Exporting...")}
              </>
            ) : (
              <>
                <Download className="mr-2 h-4 w-4" />

                {t("Export")}
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
