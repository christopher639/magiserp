import { useState, useMemo, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DollarSign, TrendingUp, AlertCircle, Download, Plus, Calendar, Receipt, Wallet, Clock, FileText, Search, Printer, XCircle, Smartphone, ChevronDown, ChevronRight, MoreVertical, LayoutDashboard, Users, Settings, CalendarDays, Percent, Edit, ToggleLeft, ToggleRight, Loader2, Trash2, Bus } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useFeeStructures } from "@/hooks/useFeeStructures";
import { useLearners } from "@/hooks/useLearners";
import { useInvoices } from "@/hooks/useInvoices";
import { useTransactions } from "@/hooks/useTransactions";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { useGrades } from "@/hooks/useGrades";
import { useFeeBalances } from "@/hooks/useFeeBalances";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { Skeleton } from "@/components/ui/skeleton";
import { RecordPaymentDialog } from "@/components/RecordPaymentDialog";
import { GenerateInvoicesDialog } from "@/components/GenerateInvoicesDialog";
import { MpesaPaymentDialog } from "@/components/MpesaPaymentDialog";
import { SetFeeStructureDialogEnhanced } from "@/components/SetFeeStructureDialogEnhanced";
import { FeeStructureDocumentPreview } from "@/components/FeeStructureDocumentPreview";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { formatCurrency } from "@/lib/currency";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { downloadFeeBalanceReport } from "@/utils/feeReportGenerator";
import { generateFeeStructurePDF } from "@/utils/feeStructurePdfGenerator";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { OtherPaymentsDialog } from "@/components/OtherPaymentsDialog";
import { OtherPaymentCategoryDialog } from "@/components/OtherPaymentCategoryDialog";
import { LearnerDiscountDialog } from "@/components/LearnerDiscountDialog";
import { TransportRouteDialog } from "@/components/TransportRouteDialog";
import { useQuery, useQueryClient, useMutation } from "@tanstack/react-query";
import { useOtherPaymentCategories, type OtherPaymentCategory } from "@/hooks/useOtherPaymentCategories";
import { useTransportRoutes, type TransportRoute } from "@/hooks/useTransportRoutes";
import { recalculateLearnerInvoiceDiscounts } from "@/lib/learnerDiscounts";
import { SchoolFinanceStatement } from "@/components/Finance/SchoolFinanceStatement";
import LearnerFinanceLedger from "@/components/Finance/LearnerFinanceLedger";
import { StatCard } from "@/components/Dashboard/StatCard";
import { useFinanceOverview } from "@/hooks/useFinanceOverview";
import { useLanguage } from "@/contexts/LanguageContext";

// Finance navigation items
const financeNav = [
  { id: "overview", name: "Analytics", icon: LayoutDashboard, color: "text-blue-500" },
  { id: "invoices", name: "Invoices", icon: Receipt, color: "text-green-500" },
  { id: "statement", name: "Statement", icon: FileText, color: "text-indigo-500" },
  { id: "learner", name: "Learner Account", icon: Users, color: "text-violet-500" },
  { id: "structures", name: "Fee Structures", icon: Settings, color: "text-amber-500" },
  { id: "discounts", name: "Discounts", icon: Percent, color: "text-pink-500" },
  { id: "other", name: "Other Payments", icon: Wallet, color: "text-teal-500" },
  { id: "transport", name: "Routes", icon: Bus, color: "text-orange-500" },
];

interface FeeManagementProps {
  /** Render inside the dedicated finance dashboard instead of the admin shell. */
  embedded?: boolean;
  /** Navigation is supplied by the parent dashboard. */
  hideNavigation?: boolean;
}

const FeeManagement = ({ embedded = false, hideNavigation = false }: FeeManagementProps) => {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeSection = searchParams.get("section") || "overview";
  const { toast } = useToast();
  const { schoolInfo } = useSchoolInfo();
  
  const [dateRange, setDateRange] = useState<{ start?: Date; end?: Date }>({});
  const {
    summary: overview,
    trend: trendData,
    recentPayments,
    loading: overviewLoading,
    refetch: refetchOverview,
  } = useFinanceOverview(dateRange.start, dateRange.end);
  const { structures, loading: structuresLoading } = useFeeStructures();

  // Invoices state
  const { invoices, loading: invoicesLoading, bulkGenerateInvoices, cancelInvoice, deleteInvoice, fetchInvoices } = useInvoices();
  const { grades } = useGrades();
  const { currentPeriod } = useAcademicPeriods();
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedInvoice, setSelectedInvoice] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [selectedGradeForReport, setSelectedGradeForReport] = useState<string | undefined>(undefined);
  const [cancelDialogOpen, setCancelDialogOpen] = useState(false);
  const [invoiceToCancel, setInvoiceToCancel] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [deleteInvoiceDialogOpen, setDeleteInvoiceDialogOpen] = useState(false);
  const [invoiceToDelete, setInvoiceToDelete] = useState<any>(null);
  const [editFeeStructureOpen, setEditFeeStructureOpen] = useState(false);
  const [selectedFeeStructure, setSelectedFeeStructure] = useState<any>(null);
  const [mpesaDialogOpen, setMpesaDialogOpen] = useState(false);
  const [mpesaInvoice, setMpesaInvoice] = useState<any>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [structureYearFilter, setStructureYearFilter] = useState("all");
  const [structureGradeFilter, setStructureGradeFilter] = useState("all");
  const [structureBoardingFilter, setStructureBoardingFilter] = useState("all");

  // Discounts state
  const queryClient = useQueryClient();
  const [discountSearchQuery, setDiscountSearchQuery] = useState("");
  const [editDiscountDialog, setEditDiscountDialog] = useState<{ open: boolean; learnerId: string; learnerName: string }>({
    open: false,
    learnerId: "",
    learnerName: "",
  });
  const [togglingDiscountId, setTogglingDiscountId] = useState<string | null>(null);

  // Other Payments state
  const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<OtherPaymentCategory | null>(null);
  const { categories: paymentCategories, loading: categoriesLoading, createCategory, updateCategory, deleteCategory, upsertGradeAmounts } = useOtherPaymentCategories();
  const [otherPaymentsSearchQuery, setOtherPaymentsSearchQuery] = useState("");
  const [deletingCategoryId, setDeletingCategoryId] = useState<string | null>(null);

  // Transport Routes state
  const { routes: transportRoutes, loading: transportRoutesLoading, deleteRoute } = useTransportRoutes();
  const [transportRouteDialogOpen, setTransportRouteDialogOpen] = useState(false);
  const [editingRoute, setEditingRoute] = useState<TransportRoute | null>(null);

  // Fetch discounts
  const { data: discounts, isLoading: discountsLoading } = useQuery({
    queryKey: ["financeDiscounts"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("learner_discounts")
        .select(`
          id,
          learner_id,
          discount_percentage,
          discount_reason,
          applies_to_year,
          applies_to_term,
          is_active,
          created_at,
          learner:learners(
            id,
            first_name,
            last_name,
            admission_number,
            current_grade:grades(name),
            current_stream:streams(name)
          )
        `)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  // Fetch other payments
  const { data: otherPayments, isLoading: otherPaymentsLoading } = useQuery({
    queryKey: ["financeOtherPayments"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("other_payments")
        .select(`
          *,
          learner:learners(
            id,
            first_name,
            last_name,
            admission_number,
            current_grade:grades(name)
          )
        `)
        .order("payment_date", { ascending: false });
      if (error) throw error;
      return data;
    },
  });

  const filteredDiscounts = discounts?.filter((d: any) => {
    if (!discountSearchQuery) return true;
    const search = discountSearchQuery.toLowerCase();
    const learnerName = `${d.learner?.first_name} ${d.learner?.last_name}`.toLowerCase();
    const admNo = d.learner?.admission_number?.toLowerCase() || "";
    return learnerName.includes(search) || admNo.includes(search);
  });

  const filteredOtherPayments = otherPayments?.filter((p: any) => {
    if (!otherPaymentsSearchQuery) return true;
    const search = otherPaymentsSearchQuery.toLowerCase();
    const learnerName = `${p.learner?.first_name} ${p.learner?.last_name}`.toLowerCase();
    const admNo = p.learner?.admission_number?.toLowerCase() || "";
    const paymentType = p.payment_type?.toLowerCase() || "";
    return learnerName.includes(search) || admNo.includes(search) || paymentType.includes(search);
  });

  const handleToggleDiscount = async (discountId: string, currentStatus: boolean) => {
    setTogglingDiscountId(discountId);
    try {
      const target = discounts?.find((d: any) => d.id === discountId);
      const { error } = await azureApi
        .from("learner_discounts")
        .update({ is_active: !currentStatus, updated_at: new Date().toISOString() })
        .eq("id", discountId);
      if (error) throw error;
      if (target?.learner_id) {
        await recalculateLearnerInvoiceDiscounts(target.learner_id);
      }
      toast({
        title: currentStatus ? "Discount deactivated" : "Discount activated",
        description: `The discount has been ${currentStatus ? "deactivated" : "activated"} successfully.`,
      });
      queryClient.invalidateQueries({ queryKey: ["financeDiscounts"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setTogglingDiscountId(null);
    }
  };

  const handleSaveCategory = async (data: { name: string; amount: number; description?: string; is_per_term?: boolean; gradeAmounts?: { gradeId: string; amount: number }[] }) => {
    const { gradeAmounts: gradeAmountsData, ...categoryData } = data;
    
    if (editingCategory) {
      await updateCategory.mutateAsync({ id: editingCategory.id, ...categoryData });
      // Update grade amounts
      if (gradeAmountsData) {
        await upsertGradeAmounts.mutateAsync({ categoryId: editingCategory.id, gradeAmounts: gradeAmountsData });
      }
    } else {
      const result = await createCategory.mutateAsync(categoryData);
      // Add grade amounts for new category
      if (gradeAmountsData && gradeAmountsData.length > 0 && result?.id) {
        await upsertGradeAmounts.mutateAsync({ categoryId: result.id, gradeAmounts: gradeAmountsData });
      }
    }
    setEditingCategory(null);
  };

  const handleDeleteCategory = async (id: string) => {
    setDeletingCategoryId(id);
    try {
      await deleteCategory.mutateAsync(id);
    } finally {
      setDeletingCategoryId(null);
    }
  };

  const handleToggleCategory = async (category: OtherPaymentCategory) => {
    await updateCategory.mutateAsync({ id: category.id, is_active: !category.is_active });
  };

  // Learner Fees state
  const [selectedLearnerId, setSelectedLearnerId] = useState<string>("");
  const [learnerAccountSection, setLearnerAccountSection] = useState<"personal" | "statement" | "entries" | "balance">("personal");
  const [admissionSearch, setAdmissionSearch] = useState("");
  const [feePayments, setFeePayments] = useState<any[]>([]);
  const { learners, loading: learnersLoading } = useLearners();
  const { invoices: learnerInvoices, loading: learnerInvoicesLoading } = useInvoices(selectedLearnerId);
  const { transactions, loading: transactionsLoading } = useTransactions(undefined, selectedLearnerId);
  const selectedLearner = learners.find(l => l.id === selectedLearnerId);
  const matchingLearners = useMemo(() => {
    const query = admissionSearch.trim().toLowerCase();
    if (!query) return learners.slice(0, 8);
    return learners.filter((learner) => {
      const name = `${learner.first_name} ${learner.last_name}`.toLowerCase();
      return learner.admission_number?.toLowerCase().includes(query) || name.includes(query);
    }).slice(0, 8);
  }, [admissionSearch, learners]);

  const { balances, loading: balancesLoading } = useFeeBalances({
    gradeId: selectedGradeForReport,
    academicYear: currentPeriod?.academic_year || "",
    term: currentPeriod?.term || "term_1",
  });

  // Fetch fee_payments for selected learner
  useEffect(() => {
    const fetchLearnerFeePayments = async () => {
      if (!selectedLearnerId) {
        setFeePayments([]);
        return;
      }
      
      const { data } = await azureApi
        .from("fee_payments")
        .select(`*, fee_structure:fee_structures(academic_year, term)`)
        .eq("learner_id", selectedLearnerId)
        .order("payment_date", { ascending: false });
      
      setFeePayments(data || []);
    };
    
    fetchLearnerFeePayments();
  }, [selectedLearnerId]);

  const handleSectionChange = (value: string) => {
    setSearchParams({ section: value });
  };

  const handlePaymentSuccess = () => {
    refetchOverview();
    fetchInvoices();
  };

  // Invoice helpers
  const recentInvoicesStats = useMemo(() => {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const recentInvoices = invoices.filter((inv) => new Date(inv.created_at) >= thirtyDaysAgo);
    
    return {
      count: recentInvoices.length,
    };
  }, [invoices]);

  // A later-term invoice includes any unpaid earlier-term balance as a line item.
  // Excluding that carry-forward here prevents the same charge appearing in both term groups.
  const getCarriedForwardAmount = (invoice: any) =>
    (invoice.line_items || [])
      .filter((item: any) => /previous balance|carried forward|brought forward/i.test(item.item_name || ""))
      .reduce((sum: number, item: any) => sum + Number(item.amount || 0), 0);

  const getCurrentTermInvoiceAmount = (invoice: any) =>
    Math.max(0, Number(invoice.total_amount || 0) - getCarriedForwardAmount(invoice));

  const getCurrentTermInvoiceBalance = (invoice: any) =>
    Math.max(0, Number(invoice.balance_due || 0) - getCarriedForwardAmount(invoice));

  const groupedInvoices = useMemo(() => {
    const filtered = invoices.filter((invoice) => {
      const matchesSearch =
        invoice.invoice_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.learner?.first_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.learner?.last_name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.learner?.admission_number?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        invoice.grade?.name?.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesStatus = statusFilter === "all" || invoice.status === statusFilter;
      const matchesGrade = gradeFilter === "all" || invoice.grade_id === gradeFilter;

      return matchesSearch && matchesStatus && matchesGrade;
    });

    const grouped = filtered.reduce((acc: any, invoice) => {
      const key = `${invoice.grade_id}-${invoice.term}-${invoice.academic_year}`;
      if (!acc[key]) {
        acc[key] = {
          grade: invoice.grade,
          term: invoice.term,
          academicYear: invoice.academic_year,
          gradeId: invoice.grade_id,
          feeStructureId: invoice.fee_structure_id,
          invoices: [],
          totalAmount: 0,
          totalPaid: 0,
          totalBalance: 0,
        };
      }
      acc[key].invoices.push(invoice);
      acc[key].totalAmount += getCurrentTermInvoiceAmount(invoice);
      acc[key].totalPaid += Number(invoice.amount_paid);
      acc[key].totalBalance += getCurrentTermInvoiceBalance(invoice);
      return acc;
    }, {});

    return Object.values(grouped);
  }, [invoices, searchQuery, statusFilter, gradeFilter]);

  const toggleGroupExpansion = (groupKey: string) => {
    setExpandedGroups((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(groupKey)) {
        newSet.delete(groupKey);
      } else {
        newSet.add(groupKey);
      }
      return newSet;
    });
  };

  const getStatusBadge = (status: string) => {
    const styles: Record<string, string> = {
      paid: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-300",
      partial: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300",
      overdue: "bg-destructive/10 text-destructive dark:bg-destructive/20 dark:text-destructive",
      cancelled: "bg-muted text-muted-foreground",
      generated: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-300",
    };
    return styles[status] || styles.generated;
  };

  const handleRecordPayment = (invoice: any) => {
    setSelectedInvoice(invoice);
    setPaymentDialogOpen(true);
  };

  const handleMpesaPayment = (invoice: any) => {
    setMpesaInvoice(invoice);
    setMpesaDialogOpen(true);
  };

  const handleGenerateInvoices = async (
    academicYear: string,
    term: "term_1" | "term_2" | "term_3",
    gradeId?: string
  ) => {
    await bulkGenerateInvoices(academicYear, term, gradeId);
    setGenerateDialogOpen(false);
  };

  const handleCancelInvoice = (invoice: any) => {
    setInvoiceToCancel(invoice);
    setCancelDialogOpen(true);
  };

  const confirmCancelInvoice = async () => {
    if (!invoiceToCancel || !cancelReason.trim()) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Please provide a reason for cancellation"),
        variant: "destructive",
      });
      return;
    }

    try {
      await cancelInvoice(invoiceToCancel.id, cancelReason);
      setCancelDialogOpen(false);
      setInvoiceToCancel(null);
      setCancelReason("");
      fetchInvoices();
    } catch (error) {
      console.error("Error cancelling invoice:", error);
    }
  };

  const handleDeleteInvoice = (invoice: any) => {
    setInvoiceToDelete(invoice);
    setDeleteInvoiceDialogOpen(true);
  };

  const confirmDeleteInvoice = async () => {
    if (!invoiceToDelete) return;
    try {
      await deleteInvoice(invoiceToDelete.id);
      setDeleteInvoiceDialogOpen(false);
      setInvoiceToDelete(null);
      fetchInvoices();
    } catch (error) {
      console.error("Error deleting invoice:", error);
    }
  };

  const handlePrintInvoice = async (invoice: any) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const { data: school } = await azureApi.from("school_info").select("*").single();

    const getStatusClass = (status: string) => {
      const statusMap: Record<string, string> = {
        generated: "background-color: #fef3c7; color: #92400e;",
        partial: "background-color: #dbeafe; color: #1e40af;",
        paid: "background-color: #d1fae5; color: #065f46;",
        overdue: "background-color: #fee2e2; color: #991b1b;",
        cancelled: "background-color: #f3f4f6; color: #374151;",
      };
      return statusMap[status] || statusMap.generated;
    };

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Invoice ${invoice.invoice_number}</title>
          <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
          <style>
            body { font-family: Poppins, sans-serif; font-size: 16px; padding: 40px; max-width: 800px; margin: 0 auto; }
            body * { font-family: inherit !important; font-size: inherit !important; }
            .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
            .logo { max-width: 80px; margin-bottom: 10px; }
            .school-name { font-weight: bold; margin: 10px 0; }
            .school-details { color: #666; }
            .invoice-title { text-align: center; font-weight: bold; margin: 20px 0; }
            .invoice-info { display: flex; justify-content: space-between; margin: 20px 0; }
            .info-section { flex: 1; }
            .info-label { font-weight: bold; color: #333; }
            table { width: 100%; border-collapse: collapse; margin: 20px 0; }
            th, td { border: 1px solid #ddd; padding: 10px; text-align: left; }
            th { background-color: #f5f5f5; font-weight: bold; }
            .totals { margin-top: 20px; text-align: right; }
            .total-row { display: flex; justify-content: flex-end; margin: 5px 0; }
            .total-label { width: 150px; font-weight: bold; }
            .total-value { width: 150px; text-align: right; }
            .grand-total { border-top: 2px solid #333; padding-top: 10px; margin-top: 10px; }
            .status-badge { display: inline-block; padding: 4px 12px; border-radius: 4px; font-weight: bold; }
            .footer { margin-top: 40px; text-align: center; color: #666; }
            @media print { body { padding: 20px; } }
          </style>
        </head>
        <body>
          <div class="header">
            ${school?.logo_url ? `<img src="${school.logo_url}" alt="Logo" class="logo" />` : ''}
            <div class="school-name">${school?.school_name || "School Name"}</div>
            <div class="school-details">
              ${school?.address ? `<div>${school.address}</div>` : ''}
              ${school?.phone ? `<div>Tel: ${school.phone}</div>` : ''}
              ${school?.email ? `<div>Email: ${school.email}</div>` : ''}
            </div>
          </div>
          <div class="invoice-title">FEE INVOICE</div>
          <div class="invoice-info">
            <div class="info-section">
              <div><span class="info-label">Invoice #:</span> ${invoice.invoice_number}</div>
              <div><span class="info-label">Issue Date:</span> ${new Date(invoice.issue_date).toLocaleDateString()}</div>
              <div><span class="info-label">Due Date:</span> ${new Date(invoice.due_date).toLocaleDateString()}</div>
              <div><span class="info-label">Status:</span> <span class="status-badge" style="${getStatusClass(invoice.status)}">${invoice.status.toUpperCase()}</span></div>
            </div>
            <div class="info-section">
              <div><span class="info-label">Learner:</span> ${invoice.learner?.first_name} ${invoice.learner?.last_name}</div>
              <div><span class="info-label">Adm. No:</span> ${invoice.learner?.admission_number}</div>
              <div><span class="info-label">Grade:</span> ${invoice.grade?.name}</div>
              <div><span class="info-label">Period:</span> ${invoice.academic_year} - ${invoice.term?.replace("_", " ").toUpperCase()}</div>
            </div>
          </div>
          <table>
            <thead><tr><th>Item</th><th>Description</th><th style="text-align: right">Amount</th></tr></thead>
            <tbody>
              ${invoice.line_items?.map((item: any) => `
                <tr><td>${item.item_name}</td><td>${item.description || '-'}</td><td style="text-align: right">${formatCurrency(item.amount)}</td></tr>
              `).join('') || '<tr><td colspan="3">No items</td></tr>'}
            </tbody>
          </table>
          <div class="totals">
            <div class="total-row"><div class="total-label">Subtotal:</div><div class="total-value">${formatCurrency(invoice.total_amount)}</div></div>
            ${invoice.discount_amount > 0 ? `<div class="total-row"><div class="total-label">Discount:</div><div class="total-value">-${formatCurrency(invoice.discount_amount)}</div></div>` : ''}
            <div class="total-row grand-total"><div class="total-label">Total:</div><div class="total-value">${formatCurrency(invoice.total_amount - (invoice.discount_amount || 0))}</div></div>
            <div class="total-row"><div class="total-label">Paid:</div><div class="total-value">${formatCurrency(invoice.amount_paid)}</div></div>
            <div class="total-row grand-total"><div class="total-label">Balance:</div><div class="total-value">${formatCurrency(invoice.balance_due)}</div></div>
          </div>
          <div class="footer"><p>Thank you for your payment.</p><p>This is a computer-generated invoice.</p></div>
        </body>
      </html>
    `);

    printWindow.document.close();
    setTimeout(() => {
      printWindow.focus();
      printWindow.print();
    }, 500);
  };

  // Learner fees calculations
  const currentTermInvoice = learnerInvoices.find(
    inv => inv.academic_year === currentPeriod?.academic_year && inv.term === currentPeriod?.term
  );

  const currentTermTransactions = transactions.filter(
    t => t.invoice?.academic_year === currentPeriod?.academic_year && t.invoice?.term === currentPeriod?.term
  );
  
  const currentTermFeePayments = feePayments.filter(
    p => p.fee_structure?.academic_year === currentPeriod?.academic_year && p.fee_structure?.term === currentPeriod?.term
  );
  
  const currentTermPaid = currentTermTransactions.reduce((sum, t) => sum + Number(t.amount_paid), 0) +
                          currentTermFeePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);
  const currentTermFees = currentTermInvoice ? Number(currentTermInvoice.total_amount) - Number(currentTermInvoice.discount_amount || 0) : 0;
  const currentTermBalance = currentTermFees - currentTermPaid;

  // Current year calculations - use fee structures for full year projection
  // Get fee structures for the current academic year that match learner's grade and boarding status
  const learnerGradeId = selectedLearner?.current_grade_id;
  const learnerBoardingStatus = selectedLearner?.boarding_status;
  
  // Calculate projected yearly fees from fee structures (all 3 terms)
  const currentYearStructures = structures.filter(
    s => s.academic_year === currentPeriod?.academic_year && s.grade_id === learnerGradeId
  );
  
  // For each term, find the best matching structure (exact boarding status match first, then general)
  const terms: Array<"term_1" | "term_2" | "term_3"> = ["term_1", "term_2", "term_3"];
  const projectedYearlyFees = terms.reduce((total, term) => {
    const termStructures = currentYearStructures.filter(s => s.term === term);
    // First try exact match, then null (general)
    const matchedStructure = termStructures.find(s => s.boarding_status === learnerBoardingStatus) ||
                             termStructures.find(s => s.boarding_status === null) ||
                             termStructures[0];
    return total + (matchedStructure?.amount || 0);
  }, 0);
  
  // Calculate discounts from existing invoices for the year
  const currentYearInvoices = learnerInvoices.filter(
    inv => inv.academic_year === currentPeriod?.academic_year
  );
  const currentYearDiscounts = currentYearInvoices.reduce((sum, inv) => sum + Number(inv.discount_amount || 0), 0);
  const currentYearFees = projectedYearlyFees - currentYearDiscounts;
  
  const currentYearTransactions = transactions.filter(
    t => t.invoice?.academic_year === currentPeriod?.academic_year
  );
  const currentYearFeePayments = feePayments.filter(
    p => p.fee_structure?.academic_year === currentPeriod?.academic_year
  );
  const currentYearPaid = currentYearTransactions.reduce((sum, t) => sum + Number(t.amount_paid), 0) +
                          currentYearFeePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);
  const currentYearBalance = currentYearFees - currentYearPaid;

  const learnerTotalDue = learnerInvoices.reduce((sum, inv) => sum + Number(inv.total_amount), 0);
  const learnerTotalPaid = transactions.reduce((sum, t) => sum + Number(t.amount_paid), 0) +
                           feePayments.reduce((sum, p) => sum + Number(p.amount_paid), 0);
  const learnerOverallBalance = learnerTotalDue - learnerTotalPaid;

  // Fee structure helpers
  const uniqueAcademicYears = useMemo(() => {
    const years = new Set(structures.map(s => s.academic_year));
    return Array.from(years).sort().reverse();
  }, [structures]);

  // Check if any filter is applied (not "all")
  const hasStructureFiltersApplied = structureYearFilter !== "all" || structureGradeFilter !== "all" || structureBoardingFilter !== "all";

  const filteredStructures = useMemo(() => {
    // Only return structures if at least one filter is applied
    if (!hasStructureFiltersApplied) return [];
    
    return structures.filter(s => {
      const matchesYear = structureYearFilter === "all" ? true : s.academic_year === structureYearFilter;
      const matchesGrade = structureGradeFilter === "all" ? true : s.grade_id === structureGradeFilter;
      const matchesBoarding = structureBoardingFilter === "all" 
        ? true 
        : structureBoardingFilter === "general" 
          ? s.boarding_status === null 
          : s.boarding_status === structureBoardingFilter;
      return matchesYear && matchesGrade && matchesBoarding;
    });
  }, [structures, structureYearFilter, structureGradeFilter, structureBoardingFilter, hasStructureFiltersApplied]);

  const handleDownloadFeeStructure = () => {
    const gradeName = grades.find(g => g.id === structureGradeFilter)?.name || "";
    generateFeeStructurePDF(filteredStructures, schoolInfo, structureYearFilter, gradeName);
  };

  // Render content based on active section
  const renderContent = () => {
    switch (activeSection) {
      case "statement":
        return <SchoolFinanceStatement />;
      case "overview":
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 lg:flex lg:items-baseline lg:gap-2">
                <h2 className="text-lg font-semibold">{translatePage("Analytics")}</h2>
                <p className="text-sm text-muted-foreground lg:text-base">{translatePage("Financial summary and trends")}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-8 gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline text-xs">
                        {dateRange.start && dateRange.end
                          ? `${format(dateRange.start, "MMM d")} - ${format(dateRange.end, "MMM d")}`
                          : "Date Range"}
                      </span>
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="end">
                    <div className="p-3 space-y-2">
                      <div>
                        <p className="text-sm font-medium mb-2">{translatePage("Start Date")}</p>
                        <CalendarComponent
                          mode="single"
                          selected={dateRange.start}
                          onSelect={(date) => setDateRange({ ...dateRange, start: date })}
                          className="pointer-events-auto"
                        />
                      </div>
                      <div>
                        <p className="text-sm font-medium mb-2">{translatePage("End Date")}</p>
                        <CalendarComponent
                          mode="single"
                          selected={dateRange.end}
                          onSelect={(date) => setDateRange({ ...dateRange, end: date })}
                          disabled={(date) => dateRange.start ? date < dateRange.start : false}
                          className="pointer-events-auto"
                        />
                      </div>
                      <Button variant="outline" size="sm" className="w-full" onClick={() => setDateRange({})}>

                        {translatePage("Clear")}
                      </Button>
                    </div>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            {/* Stats — all figures come from the learner fee ledger */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
              {[
                { title: "Billed", value: overviewLoading ? "..." : formatCurrency(overview.totalCharged), icon: Receipt },
                { title: "Collected", value: overviewLoading ? "..." : formatCurrency(overview.totalPaid), icon: DollarSign },
                { title: "Discounts & Waivers", value: overviewLoading ? "..." : formatCurrency(overview.totalDiscounts + overview.totalWrittenOff), icon: Percent },
                { title: "Outstanding", value: overviewLoading ? "..." : formatCurrency(Math.max(0, overview.closingBalance)), icon: AlertCircle },
              ].map((stat) => (
                <StatCard key={stat.title} {...stat} />
              ))}
            </div>

            {/* Two Column Layout */}
            <div className="grid gap-4 lg:grid-cols-2">
              {/* Chart */}
              <Card>
                <CardHeader className="py-4 px-4">
                  <CardTitle className="text-base font-medium">{translatePage("Payment Trend")}</CardTitle>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  {overviewLoading ? (
                    <Skeleton className="h-[180px] w-full" />
                  ) : trendData.length === 0 ? (
                    <div className="h-[180px] flex items-center justify-center text-muted-foreground text-sm">

                      {translatePage("No data available")}
                    </div>
                  ) : (
                    <ChartContainer config={{ amount: { label: "Amount", color: "hsl(var(--success))" } }} className="h-[180px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={trendData}>
                          <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                          <XAxis dataKey="date" tickFormatter={(value) => format(new Date(value), "MMM dd")} className="text-xs" />
                          <YAxis tickFormatter={(value) => formatCurrency(value).replace('.00', '')} className="text-xs" />
                          <ChartTooltip content={<ChartTooltipContent labelFormatter={(value) => format(new Date(value), "PPP")} formatter={(value) => formatCurrency(Number(value))} />} />
                          <Line type="monotone" dataKey="amount" stroke="hsl(var(--success))" strokeWidth={2} dot={{ fill: "hsl(var(--success))" }} />
                        </LineChart>
                      </ResponsiveContainer>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>

              {/* Recent Payments */}
              <Card>
                <CardHeader className="py-4 px-4">
                  <CardTitle className="text-base font-medium">{translatePage("Recent Payments")}</CardTitle>
                </CardHeader>
                <CardContent className="px-0 pb-0">
                  {overviewLoading ? (
                    <div className="px-4 pb-4 space-y-2">
                      {[1, 2, 3].map((i) => (<Skeleton key={i} className="h-10 w-full" />))}
                    </div>
                  ) : recentPayments.length === 0 ? (
                    <div className="text-center py-8 px-4">
                      <p className="text-muted-foreground text-sm mb-2">{translatePage("No payments yet")}</p>
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-muted/50">
                          <TableHead className="py-2 text-sm">{translatePage("Date")}</TableHead>
                          <TableHead className="py-2 text-sm">{translatePage("Admission")}</TableHead>
                          <TableHead className="py-2 text-sm">{translatePage("Name")}</TableHead>
                          <TableHead className="py-2 text-sm hidden md:table-cell">{translatePage("Grade")}</TableHead>
                          <TableHead className="py-2 text-sm text-right">{translatePage("Amount")}</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {recentPayments.slice(0, 5).map((payment) => (
                          <TableRow key={payment.id}>
                            <TableCell className="py-2 text-sm whitespace-nowrap">{format(new Date(payment.date), "dd MMM yyyy")}</TableCell>
                            <TableCell className="py-2 text-sm font-mono">{payment.admissionNumber || 'N/A'}</TableCell>
                            <TableCell className="py-2 text-sm">{payment.learnerName}</TableCell>
                            <TableCell className="py-2 text-sm hidden md:table-cell">{payment.gradeName || 'N/A'}</TableCell>
                            <TableCell className="py-2 text-sm text-right font-medium">{formatCurrency(payment.amount)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        );

      case "invoices":
        return (
          <div className="space-y-5">
            <Card className="border border-border/70 p-4 sm:p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">{translatePage("Finance operations")}</p>
                  <h2 className="mt-1 text-xl font-bold tracking-tight sm:text-2xl">{translatePage("Invoice centre")}</h2>
                  <p className="mt-1 text-sm text-muted-foreground">{translatePage("Create, review, and collect learner fee invoices.")}</p>
                </div>
                <Button className="h-9 shrink-0 shadow-sm" onClick={() => setGenerateDialogOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />

                  {translatePage("Generate invoices")}
                </Button>
              </div>
            </Card>

            <Card className="border border-border/70 p-3 sm:p-4">
              <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">{translatePage("Find invoices")}</p>
                  <p className="text-xs text-muted-foreground">{translatePage("Search by learner, admission number, grade, or invoice number.")}</p>
                </div>
                <Badge variant="secondary" className="shrink-0 text-xs">{invoices.length}  {translatePage("total")}</Badge>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <div className="relative w-full flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input placeholder={translatePage("Search invoices...")} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="h-10 pl-9 text-sm" />
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Select value={statusFilter} onValueChange={setStatusFilter}>
                    <SelectTrigger className="h-10 w-full sm:w-[130px]">
                      <SelectValue placeholder={translatePage("Status")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All statuses")}</SelectItem>
                      <SelectItem value="generated">{translatePage("Generated")}</SelectItem>
                      <SelectItem value="partial">{translatePage("Partial")}</SelectItem>
                      <SelectItem value="paid">{translatePage("Paid")}</SelectItem>
                      <SelectItem value="overdue">{translatePage("Overdue")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={gradeFilter} onValueChange={setGradeFilter}>
                    <SelectTrigger className="h-10 w-full sm:w-[130px]">
                      <SelectValue placeholder={translatePage("Grade")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All grades")}</SelectItem>
                      {grades.map((grade) => (<SelectItem key={grade.id} value={grade.id}>{grade.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </Card>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { icon: Receipt, label: "New invoices", value: recentInvoicesStats.count, detail: "Last 30 days", tone: "border-blue-500/20 bg-blue-500/5 text-blue-600" },
                { icon: TrendingUp, label: "Total billed", value: formatCurrency(overview.totalCharged), detail: "Invoice value", tone: "border-violet-500/20 bg-violet-500/5 text-violet-600" },
                { icon: Wallet, label: "Collected", value: formatCurrency(overview.totalPaid), detail: "Payments received", tone: "border-emerald-500/20 bg-emerald-500/5 text-emerald-600" },
                { icon: Clock, label: "Outstanding", value: formatCurrency(Math.max(0, overview.closingBalance)), detail: "Awaiting payment", tone: "border-amber-500/20 bg-amber-500/5 text-amber-600" },
              ].map((stat) => (
                <Card key={stat.label} className={cn("border p-3 sm:p-4", stat.tone)}>
                  <div className="flex flex-col items-start gap-2">
                    <stat.icon className="h-4 w-4 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium opacity-80">{stat.label}</p>
                      <p className="mt-1 break-words text-sm font-bold text-foreground sm:text-base">{stat.value}</p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">{stat.detail}</p>
                    </div>
                  </div>
                </Card>
              ))}
            </div>

            <div className="flex items-center justify-between px-1">
              <div>
                <h3 className="text-base font-semibold">{translatePage("Invoice groups")}</h3>
                <p className="text-xs text-muted-foreground">{translatePage("Organised by grade, term, and academic year.")}</p>
              </div>
              {!invoicesLoading && <Badge variant="outline">{groupedInvoices.length}  {translatePage("groups")}</Badge>}
            </div>

            {invoicesLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (<Skeleton key={i} className="h-20 w-full rounded-2xl" />))}
              </div>
            ) : groupedInvoices.length === 0 ? (
              <Card className="border border-dashed py-12 text-center">
                <FileText className="mx-auto h-8 w-8 text-muted-foreground/60" />
                <p className="mt-3 text-sm font-medium">{translatePage("No invoices match your filters")}</p>
                <p className="mt-1 text-xs text-muted-foreground">{translatePage("Try changing the search, status, or grade filter.")}</p>
              </Card>
            ) : (
              <Card className="overflow-hidden border border-black/70 dark:border-white/50">
                {groupedInvoices.map((group: any, index: number) => {
                  const groupKey = `${group.gradeId}-${group.term}-${group.academicYear}`;
                  const isExpanded = expandedGroups.has(groupKey);
                  
                  return (
                    <Collapsible key={groupKey} open={isExpanded} onOpenChange={() => toggleGroupExpansion(groupKey)} className={cn(index < groupedInvoices.length - 1 && "border-b border-black/70 dark:border-white/50")}>
                      <div className="overflow-hidden transition-colors hover:bg-muted/20">
                        <CollapsibleTrigger asChild>
                          <button type="button" className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-muted/40 sm:p-5">
                            <div className="flex min-w-0 items-center gap-3">
                              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                                {isExpanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                              </div>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-semibold">{group.grade?.name || "Unassigned grade"}</p>
                                <p className="mt-0.5 text-xs text-muted-foreground">{group.term?.replace("_", " ").toUpperCase()} · {group.academicYear} · {group.invoices.length}  {translatePage("invoices")}</p>
                              </div>
                            </div>
                            <div className="flex shrink-0 items-center gap-3 text-right sm:gap-6">
                              <div className="hidden sm:block">
                                <p className="text-[11px] text-muted-foreground">{translatePage("Term billed")}</p>
                                <p className="text-sm font-semibold">{formatCurrency(group.totalAmount)}</p>
                              </div>
                              <div>
                                <p className="text-[11px] text-muted-foreground">{translatePage("Term outstanding")}</p>
                                <p className="text-sm font-bold text-primary">{formatCurrency(group.totalBalance)}</p>
                              </div>
                            </div>
                          </button>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <div className="border-t">
                            <Table className="min-w-[640px]">
                              <TableHeader>
                                <TableRow className="border-b-2 border-black/70 bg-muted/30 dark:border-white/50">
                                  <TableHead className="py-3 text-xs">{translatePage("Invoice #")}</TableHead>
                                  <TableHead className="py-3 text-xs">{translatePage("Learner")}</TableHead>
                                  <TableHead className="py-3 text-xs text-right">{translatePage("Term fee")}</TableHead>
                                  <TableHead className="py-3 text-xs text-right">{translatePage("Term balance")}</TableHead>
                                  <TableHead className="py-3 text-xs">{translatePage("Status")}</TableHead>
                                  <TableHead className="w-10 py-3 text-xs"><span className="sr-only">{translatePage("Actions")}</span></TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {group.invoices.map((invoice: any) => (
                                  <TableRow key={invoice.id} className="border-black/50 last:border-b-0 dark:border-white/35">
                                    <TableCell className="py-3 text-xs font-mono font-medium">{invoice.invoice_number}</TableCell>
                                    <TableCell className="py-3 text-xs font-medium">{invoice.learner?.first_name} {invoice.learner?.last_name}</TableCell>
                                    <TableCell className="py-3 text-xs text-right">{formatCurrency(getCurrentTermInvoiceAmount(invoice))}</TableCell>
                                    <TableCell className="py-3 text-xs text-right font-semibold">{formatCurrency(getCurrentTermInvoiceBalance(invoice))}</TableCell>
                                    <TableCell className="py-3">
                                      <Badge className={cn("px-2 py-0.5 text-[10px] capitalize", getStatusBadge(invoice.status))}>{invoice.status}</Badge>
                                    </TableCell>
                                    <TableCell className="py-3">
                                      <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                          <Button variant="ghost" size="icon" className="h-7 w-7 rounded-lg">
                                            <MoreVertical className="h-3.5 w-3.5" />
                                          </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end">
                                          <DropdownMenuItem onClick={() => handlePrintInvoice(invoice)}>
                                            <Download className="mr-2 h-3 w-3" />{translatePage("Download")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem onClick={() => handlePrintInvoice(invoice)}>
                                            <Printer className="mr-2 h-3 w-3" />{translatePage("Print")}
                                          </DropdownMenuItem>
                                          {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
                                            <>
                                              <DropdownMenuItem onClick={() => handleRecordPayment(invoice)}>
                                                <DollarSign className="mr-2 h-3 w-3" />{translatePage("Record Payment")}
                                              </DropdownMenuItem>
                                              <DropdownMenuItem onClick={() => handleMpesaPayment(invoice)}>
                                                <Smartphone className="mr-2 h-3 w-3" />{translatePage("M-Pesa")}
                                              </DropdownMenuItem>
                                              <DropdownMenuItem onClick={() => handleCancelInvoice(invoice)} className="text-destructive">
                                                <XCircle className="mr-2 h-3 w-3" />{translatePage("Cancel")}
                                              </DropdownMenuItem>
                                            </>
                                          )}
                                          <DropdownMenuItem onClick={() => handleDeleteInvoice(invoice)} className="text-destructive">
                                            <Trash2 className="mr-2 h-3 w-3" />{translatePage("Delete Permanently")}
                                          </DropdownMenuItem>
                                        </DropdownMenuContent>
                                      </DropdownMenu>
                                    </TableCell>
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </CollapsibleContent>
                      </div>
                    </Collapsible>
                  );
                })}
              </Card>
            )}
          </div>
        );

      case "learner":
        return (
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Learner Account")}</h2>
            </div>

            <Card className="p-3">
              <div className="space-y-2">
                <Label htmlFor="finance-learner-search" className="text-sm">{translatePage("Search by admission number or learner name")}</Label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="finance-learner-search"
                    value={admissionSearch}
                    onChange={(event) => {
                      setAdmissionSearch(event.target.value);
                      if (selectedLearnerId) setSelectedLearnerId("");
                    }}
                    placeholder={translatePage("Enter admission number...")}
                    className="h-8 pl-8"
                  />
                </div>
                {admissionSearch.trim() && !selectedLearnerId && (
                  <div className="rounded-md border bg-background shadow-sm overflow-hidden">
                    {learnersLoading ? <p className="px-3 py-2 text-xs text-muted-foreground">{translatePage("Searching learners...")}</p> : matchingLearners.length === 0 ? <p className="px-3 py-2 text-xs text-muted-foreground">{translatePage("No learner found")}</p> : matchingLearners.map((learner) => (
                      <button key={learner.id} type="button" className="w-full px-3 py-2 text-left text-sm hover:bg-muted/60 border-b last:border-b-0" onClick={() => { setSelectedLearnerId(learner.id); setAdmissionSearch(learner.admission_number || ""); }}>
                        <span className="font-mono font-medium">{learner.admission_number || "No admission number"}</span>
                        <span className="ml-2">{learner.first_name} {learner.last_name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">{learner.current_grade?.name || "No grade"}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Card>

            {selectedLearnerId && selectedLearner && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                  <div className="flex min-w-0 flex-1 gap-1 overflow-x-auto">
                    {[
                      ["personal", "Personal Details"],
                      ["statement", "Fee Statement"],
                      ["invoices", "Invoices"],
                      ["entries", "Account Entries"],
                    ].map(([value, label]) => (
                      <button
                        key={value}
                        type="button"
                        onClick={() => setLearnerAccountSection(value as typeof learnerAccountSection)}
                        className={cn(
                          "whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium",
                          learnerAccountSection === value ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {learnerAccountSection === "personal" && (
                  <>
                    <Card className="p-3">
                      <div className="grid gap-3 grid-cols-2 md:grid-cols-5 text-sm">
                        <div><p className="text-xs text-muted-foreground">{translatePage("Name")}</p><p className="font-medium">{selectedLearner.first_name} {selectedLearner.last_name}</p></div>
                        <div><p className="text-xs text-muted-foreground">{translatePage("Admission")}</p><p className="font-medium">{selectedLearner.admission_number}</p></div>
                        <div><p className="text-xs text-muted-foreground">{translatePage("Grade")}</p><p className="font-medium">{selectedLearner.current_grade?.name || "N/A"}</p></div>
                        <div><p className="text-xs text-muted-foreground">{translatePage("Student Type")}</p><Badge variant="outline" className="text-xs">{selectedLearner.boarding_status === "boarder" ? "Boarder" : "Day Scholar"}</Badge></div>
                        <div><p className="text-xs text-muted-foreground">{translatePage("Year")}</p><p className="font-medium">{currentPeriod?.academic_year || "N/A"}</p></div>
                      </div>
                    </Card>

                  <Card className="rounded-xl">
                    <CardHeader className="py-3">
                      <CardTitle className="text-sm font-semibold">{translatePage("Balance by Term")}</CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0">
                      {learnerInvoicesLoading ? (
                        <p className="py-4 text-center text-sm text-muted-foreground">{translatePage("Loading...")}</p>
                      ) : learnerInvoices.length === 0 ? (
                        <p className="py-4 text-center text-sm text-muted-foreground">{translatePage("Nothing billed yet.")}</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">{translatePage("Year")}</TableHead>
                                <TableHead className="text-xs">{translatePage("Term")}</TableHead>
                                <TableHead className="text-xs text-right">{translatePage("Billed")}</TableHead>
                                <TableHead className="text-xs text-right">{translatePage("Paid / Credited")}</TableHead>
                                <TableHead className="text-xs text-right">{translatePage("Outstanding")}</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {Object.values(learnerInvoices.reduce((groups: Record<string, { year: string; term: string; billed: number; paid: number; outstanding: number }>, invoice: any) => {
                                const key = `${invoice.academic_year || "—"}-${invoice.term || "—"}`;
                                const group = groups[key] || {
                                  year: invoice.academic_year || "—",
                                  term: invoice.term || "—",
                                  billed: 0,
                                  paid: 0,
                                  outstanding: 0,
                                };
                                group.billed += getCurrentTermInvoiceAmount(invoice);
                                group.paid += Number(invoice.amount_paid || 0);
                                group.outstanding += getCurrentTermInvoiceBalance(invoice);
                                groups[key] = group;
                                return groups;
                              }, {})).map((group) => (
                                <TableRow key={`${group.year}-${group.term}`}>
                                  <TableCell className="text-sm">{group.year}</TableCell>
                                  <TableCell className="text-sm">{group.term.replace("_", " ").toUpperCase()}</TableCell>
                                  <TableCell className="text-sm text-right">{formatCurrency(group.billed)}</TableCell>
                                  <TableCell className="text-sm text-right text-emerald-700">{formatCurrency(group.paid)}</TableCell>
                                  <TableCell className={`text-sm text-right font-semibold ${group.outstanding > 0 ? "text-red-700" : "text-emerald-700"}`}>
                                    {formatCurrency(group.outstanding)}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                  </>
                )}

                {learnerAccountSection === "entries" && (
                  <LearnerFinanceLedger
                    learnerId={selectedLearner.id}
                    learnerName={`${selectedLearner.first_name} ${selectedLearner.last_name}`}
                    admissionNumber={selectedLearner.admission_number || undefined}
                    gradeId={selectedLearner.current_grade_id}
                    academicYear={currentPeriod?.academic_year}
                    currentTerm={currentPeriod?.term}
                    gradeName={selectedLearner.current_grade?.name}
                    streamName={selectedLearner.current_stream?.name}
                    boardingLabel={selectedLearner.boarding_status === "boarder" ? "Boarding" : "Day Scholar"}
                    showBalanceByTerm={false}
                    showActions={false}
                    showOfficialStatement={false}
                    showPaymentAction
                  />
                )}

                {learnerAccountSection === "statement" && (
                  <LearnerFinanceLedger
                    learnerId={selectedLearner.id}
                    learnerName={`${selectedLearner.first_name} ${selectedLearner.last_name}`}
                    admissionNumber={selectedLearner.admission_number || undefined}
                    gradeId={selectedLearner.current_grade_id}
                    academicYear={currentPeriod?.academic_year}
                    currentTerm={currentPeriod?.term}
                    gradeName={selectedLearner.current_grade?.name}
                    streamName={selectedLearner.current_stream?.name}
                    boardingLabel={selectedLearner.boarding_status === "boarder" ? "Boarding" : "Day Scholar"}
                    showBalanceByTerm={false}
                    showActions={false}
                    showAccountEntries={false}
                  />
                )}

                {learnerAccountSection === "invoices" && (
                  <div className="space-y-4">
                    <Card>
                      <CardHeader className="py-2 px-3">
                        <CardTitle className="text-sm font-medium">{translatePage("Fee Invoices")}</CardTitle>
                      </CardHeader>
                      <CardContent className="px-0 pb-0">
                        {learnerInvoicesLoading ? (
                          <p className="text-xs text-muted-foreground px-3 pb-3">{translatePage("Loading...")}</p>
                        ) : learnerInvoices.length === 0 ? (
                          <p className="text-xs text-muted-foreground px-3 pb-3">{translatePage("No invoices found")}</p>
                        ) : (
                          <Table>
                            <TableHeader>
                              <TableRow className="bg-muted/30">
                                <TableHead className="py-1.5 text-xs">{translatePage("Invoice")}</TableHead>
                                <TableHead className="py-1.5 text-xs">{translatePage("Term")}</TableHead>
                                <TableHead className="py-1.5 text-xs text-right">{translatePage("Term Balance")}</TableHead>
                                <TableHead className="py-1.5 text-xs">{translatePage("Status")}</TableHead>
                                <TableHead className="py-1.5 text-xs w-8"></TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {learnerInvoices.map((invoice) => (
                                <TableRow key={invoice.id}>
                                  <TableCell className="py-1.5 text-xs font-mono">{invoice.invoice_number}</TableCell>
                                  <TableCell className="py-1.5 text-xs">{invoice.term.replace("_", " ").toUpperCase()}</TableCell>
                                  <TableCell className="py-1.5 text-xs text-right font-medium">{formatCurrency(getCurrentTermInvoiceBalance(invoice))}</TableCell>
                                  <TableCell className="py-1.5">
                                    <Badge variant={invoice.status === "paid" ? "default" : invoice.status === "overdue" ? "destructive" : "secondary"} className="text-[10px] px-1.5 py-0">
                                      {invoice.status}
                                    </Badge>
                                  </TableCell>
                                  <TableCell className="py-1.5">
                                    <DropdownMenu>
                                      <DropdownMenuTrigger asChild>
                                        <Button variant="ghost" size="icon" className="h-6 w-6"><MoreVertical className="h-3 w-3" /></Button>
                                      </DropdownMenuTrigger>
                                      <DropdownMenuContent align="end">
                                        <DropdownMenuItem onClick={() => handlePrintInvoice(invoice)}>
                                          <Printer className="h-3 w-3 mr-2" />{translatePage("Print Invoice")}
                                        </DropdownMenuItem>
                                        {invoice.status !== "paid" && invoice.status !== "cancelled" && (
                                          <>
                                            <DropdownMenuItem onClick={() => handleRecordPayment(invoice)}>
                                              <DollarSign className="h-3 w-3 mr-2" />{translatePage("Record Payment")}
                                            </DropdownMenuItem>
                                            <DropdownMenuItem onClick={() => handleMpesaPayment(invoice)}>
                                              <Smartphone className="h-3 w-3 mr-2" />{translatePage("M-Pesa")}
                                            </DropdownMenuItem>
                                          </>
                                        )}
                                      </DropdownMenuContent>
                                    </DropdownMenu>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}

                {false && (
                  <div className="space-y-4">
                    <LearnerFinanceLedger
                      learnerId={selectedLearner.id}
                      learnerName={`${selectedLearner.first_name} ${selectedLearner.last_name}`}
                      admissionNumber={selectedLearner.admission_number || undefined}
                      gradeId={selectedLearner.current_grade_id}
                      academicYear={currentPeriod?.academic_year}
                      currentTerm={currentPeriod?.term}
                      gradeName={selectedLearner.current_grade?.name}
                      streamName={selectedLearner.current_stream?.name}
                      boardingLabel={selectedLearner.boarding_status === "boarder" ? "Boarding" : "Day Scholar"}
                      showBalanceByTerm={false}
                      showAccountEntries={false}
                    />
                    <Card>
                      <CardHeader className="py-2 px-3">
                        <CardTitle className="text-sm font-medium">{translatePage("Fee Invoices")}</CardTitle>
                      </CardHeader>
                      <CardContent className="px-0 pb-0">
                        {learnerInvoicesLoading ? (
                          <p className="text-xs text-muted-foreground px-3 pb-3">{translatePage("Loading...")}</p>
                        ) : learnerInvoices.length === 0 ? (
                          <p className="text-xs text-muted-foreground px-3 pb-3">{translatePage("No invoices found")}</p>
                        ) : (
                          <Table>
                          <TableHeader>
                            <TableRow className="bg-muted/30">
                              <TableHead className="py-1.5 text-xs">{translatePage("Invoice")}</TableHead>
                              <TableHead className="py-1.5 text-xs">{translatePage("Term")}</TableHead>
                              <TableHead className="py-1.5 text-xs text-right">{translatePage("Term Balance")}</TableHead>
                              <TableHead className="py-1.5 text-xs">{translatePage("Status")}</TableHead>
                              <TableHead className="py-1.5 text-xs w-8"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {learnerInvoices.map((invoice) => (
                              <TableRow key={invoice.id}>
                                <TableCell className="py-1.5 text-xs font-mono">{invoice.invoice_number}</TableCell>
                                <TableCell className="py-1.5 text-xs">{invoice.term.replace("_", " ").toUpperCase()}</TableCell>
                              <TableCell className="py-1.5 text-xs text-right font-medium">
                                  {formatCurrency(getCurrentTermInvoiceBalance(invoice))}
                                </TableCell>
                                <TableCell className="py-1.5">
                                  <Badge variant={invoice.status === 'paid' ? 'default' : invoice.status === 'overdue' ? 'destructive' : 'secondary'} className="text-[10px] px-1.5 py-0">
                                    {invoice.status}
                                  </Badge>
                                </TableCell>
                                <TableCell className="py-1.5">
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <Button variant="ghost" size="icon" className="h-6 w-6">
                                        <MoreVertical className="h-3 w-3" />
                                      </Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end">
                                      <DropdownMenuItem onClick={() => handlePrintInvoice(invoice)}>
                                        <Printer className="h-3 w-3 mr-2" />{translatePage("Print Invoice")}
                                      </DropdownMenuItem>
                                      {invoice.status !== 'paid' && invoice.status !== 'cancelled' && (
                                        <>
                                          <DropdownMenuItem onClick={() => {
                                            setSelectedInvoice(invoice);
                                            setPaymentDialogOpen(true);
                                          }}>
                                            <DollarSign className="h-3 w-3 mr-2" />{translatePage("Record Payment")}
                                          </DropdownMenuItem>
                                          <DropdownMenuItem onClick={() => handleMpesaPayment(invoice)}>
                                            <Smartphone className="h-3 w-3 mr-2" />{translatePage("M-Pesa")}
                                          </DropdownMenuItem>
                                        </>
                                      )}
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                          </Table>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                )}
              </>
            )}
          </div>
        );

      case "structures":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{translatePage("Fee Structures")}</h2>
                <p className="text-sm text-muted-foreground">{translatePage("Manage fee structures by grade and year")}</p>
              </div>
              <Button size="sm" className="h-8" onClick={() => setEditFeeStructureOpen(true)}>
                <Plus className="h-3.5 w-3.5 mr-1" />

                {translatePage("Create")}
              </Button>
            </div>

            <Card className="p-3">
              <div className="flex items-center gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  <Label className="text-sm whitespace-nowrap">{translatePage("Year")}</Label>
                  <Select value={structureYearFilter} onValueChange={setStructureYearFilter}>
                    <SelectTrigger className="h-8 w-[100px]">
                      <SelectValue placeholder={translatePage("Year")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All Years")}</SelectItem>
                      {uniqueAcademicYears.map((year) => (<SelectItem key={year} value={year}>{year}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm whitespace-nowrap">{translatePage("Grade")}</Label>
                  <Select value={structureGradeFilter} onValueChange={setStructureGradeFilter}>
                    <SelectTrigger className="h-8 w-[100px]">
                      <SelectValue placeholder={translatePage("Grade")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All Grades")}</SelectItem>
                      {grades.map((grade) => (<SelectItem key={grade.id} value={grade.id}>{grade.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="flex items-center gap-2">
                  <Label className="text-sm whitespace-nowrap">{translatePage("Type")}</Label>
                  <Select value={structureBoardingFilter} onValueChange={setStructureBoardingFilter}>
                    <SelectTrigger className="h-8 w-[120px]">
                      <SelectValue placeholder={translatePage("Student Type")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">{translatePage("All Types")}</SelectItem>
                      <SelectItem value="general">{translatePage("General")}</SelectItem>
                      <SelectItem value="day_scholar">{translatePage("Day Scholar")}</SelectItem>
                      <SelectItem value="boarder">{translatePage("Boarder")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </Card>

            {/* Fee Structures Display - PDF-like format */}
            {hasStructureFiltersApplied ? (
              <FeeStructureDocumentPreview
                structures={filteredStructures}
                academicYear={structureYearFilter === "all" ? "All Years" : structureYearFilter}
                gradeName={structureGradeFilter === "all" ? "" : grades.find(g => g.id === structureGradeFilter)?.name || ""}
                boardingType={structureBoardingFilter}
                loading={structuresLoading}
                onDownload={handleDownloadFeeStructure}
              />
            ) : (
              <Card className="py-10 text-center">
                <FileText className="h-10 w-10 mx-auto text-muted-foreground/30 mb-3" />
                <p className="text-sm text-muted-foreground">

                  {translatePage("Select year, grade, or student type to view fee structures")}
                </p>
              </Card>
            )}

            <SetFeeStructureDialogEnhanced 
              open={editFeeStructureOpen} 
              onOpenChange={(open) => {
                setEditFeeStructureOpen(open);
                if (!open) setSelectedFeeStructure(null);
              }}
              existingStructure={selectedFeeStructure}
              onSuccess={() => {
                setSelectedFeeStructure(null);
              }}
            />
          </div>
        );

      case "discounts":
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{translatePage("Fee Discounts")}</h2>
                <p className="text-sm text-muted-foreground">{translatePage("Manage individual learner discounts")}</p>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <Percent className="h-5 w-5 text-pink-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Total Discounts")}</p>
                    <p className="text-sm font-bold">{discountsLoading ? "..." : discounts?.length || 0}</p>
                  </div>
                </div>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <TrendingUp className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Active Discounts")}</p>
                    <p className="text-sm font-bold">{discountsLoading ? "..." : discounts?.filter((d: any) => d.is_active).length || 0}</p>
                  </div>
                </div>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <DollarSign className="h-5 w-5 text-amber-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Avg. Discount %")}</p>
                    <p className="text-sm font-bold">
                      {discountsLoading ? "..." : discounts?.length ? `${(discounts.reduce((sum: number, d: any) => sum + Number(d.discount_percentage), 0) / discounts.length).toFixed(1)}%` : "0%"}
                    </p>
                  </div>
                </div>
              </Card>
            </div>

            {/* Discounts Table */}
            <Card>
              <CardHeader className="py-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-medium">{translatePage("All Learner Discounts")}</CardTitle>
                  <div className="relative w-48">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder={translatePage("Search...")}
                      value={discountSearchQuery}
                      onChange={(e) => setDiscountSearchQuery(e.target.value)}
                      className="pl-7 h-8 text-sm"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                {discountsLoading ? (
                  <div className="px-4 pb-4 space-y-2">
                    {[1, 2, 3].map((i) => (<Skeleton key={i} className="h-10 w-full" />))}
                  </div>
                ) : filteredDiscounts?.length === 0 ? (
                  <div className="text-center py-8 px-4">
                    <p className="text-muted-foreground text-sm">{discountSearchQuery ? "No discounts match your search" : "No discounts assigned yet"}</p>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="py-2">{translatePage("Learner Name")}</TableHead>
                        <TableHead className="py-2">{translatePage("Adm. No")}</TableHead>
                        <TableHead className="py-2 hidden md:table-cell">{translatePage("Grade")}</TableHead>
                        <TableHead className="py-2 text-center">{translatePage("Discount %")}</TableHead>
                        <TableHead className="py-2 hidden lg:table-cell">{translatePage("Scope")}</TableHead>
                        <TableHead className="py-2 hidden lg:table-cell">{translatePage("Reason")}</TableHead>
                        <TableHead className="py-2 text-center">{translatePage("Status")}</TableHead>
                        <TableHead className="py-2 text-right">{translatePage("Actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredDiscounts?.map((discount: any) => (
                        <TableRow key={discount.id}>
                          <TableCell className="py-2 font-medium">{discount.learner?.first_name} {discount.learner?.last_name}</TableCell>
                          <TableCell className="py-2 font-mono text-xs">{discount.learner?.admission_number}</TableCell>
                          <TableCell className="py-2 hidden md:table-cell">{discount.learner?.current_grade?.name || "-"}</TableCell>
                          <TableCell className="py-2 text-center">
                            <Badge variant="secondary">{discount.discount_percentage}%</Badge>
                          </TableCell>
                          <TableCell className="py-2 hidden lg:table-cell text-xs">
                            {discount.applies_to_year || "All Years"}{discount.applies_to_term ? ` - ${String(discount.applies_to_term).replace("_", " ").toUpperCase()}` : ""}
                          </TableCell>
                          <TableCell className="py-2 hidden lg:table-cell max-w-[150px] truncate" title={discount.discount_reason}>{discount.discount_reason}</TableCell>
                          <TableCell className="py-2 text-center">
                            <Badge variant={discount.is_active ? "default" : "outline"}>{discount.is_active ? "Active" : "Inactive"}</Badge>
                          </TableCell>
                          <TableCell className="py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => setEditDiscountDialog({ open: true, learnerId: discount.learner_id, learnerName: `${discount.learner?.first_name} ${discount.learner?.last_name}` })}>
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleToggleDiscount(discount.id, discount.is_active)} disabled={togglingDiscountId === discount.id}>
                                {togglingDiscountId === discount.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : discount.is_active ? <ToggleRight className="h-3.5 w-3.5 text-foreground" /> : <ToggleLeft className="h-3.5 w-3.5 text-muted-foreground" />}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <LearnerDiscountDialog
              open={editDiscountDialog.open}
              onOpenChange={(open) => setEditDiscountDialog({ ...editDiscountDialog, open })}
              learnerId={editDiscountDialog.learnerId}
              learnerName={editDiscountDialog.learnerName}
              onSuccess={() => {
                queryClient.invalidateQueries({ queryKey: ["financeDiscounts"] });
                queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
                queryClient.invalidateQueries({ queryKey: ["invoices"] });
              }}
            />
          </div>
        );

      case "other":
        const activeCategories = paymentCategories?.filter(c => c.is_active).length || 0;
        const filteredCats = paymentCategories?.filter((c: OtherPaymentCategory) => {
          if (!otherPaymentsSearchQuery) return true;
          const search = otherPaymentsSearchQuery.toLowerCase();
          return c.name.toLowerCase().includes(search) || c.description?.toLowerCase().includes(search);
        });
        
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{translatePage("Other Payment Categories")}</h2>
                <p className="text-sm text-muted-foreground">{translatePage("Define fee categories like transport, books, uniforms that can be assigned to learners")}</p>
              </div>
              <Button size="sm" className="h-8" onClick={() => { setEditingCategory(null); setCategoryDialogOpen(true); }}>
                <Plus className="mr-1 h-3.5 w-3.5" />

                {translatePage("Create Category")}
              </Button>
            </div>

            {/* Summary Cards */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <Receipt className="h-5 w-5 text-teal-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Total Categories")}</p>
                    <p className="text-sm font-bold">{categoriesLoading ? "..." : paymentCategories?.length || 0}</p>
                  </div>
                </div>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <ToggleRight className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Active Categories")}</p>
                    <p className="text-sm font-bold">{categoriesLoading ? "..." : activeCategories}</p>
                  </div>
                </div>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <Users className="h-5 w-5 text-amber-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Category Count")}</p>
                    <p className="text-sm font-bold">{categoriesLoading ? "..." : paymentCategories?.length || 0}</p>
                  </div>
                </div>
              </Card>
            </div>

            {/* Categories Table */}
            <Card>
              <CardHeader className="py-4">
                <div className="flex items-center justify-between">
                  <CardTitle className="text-base font-medium">{translatePage("Payment Categories")}</CardTitle>
                  <div className="relative w-48">
                    <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder={translatePage("Search...")}
                      value={otherPaymentsSearchQuery}
                      onChange={(e) => setOtherPaymentsSearchQuery(e.target.value)}
                      className="pl-7 h-8 text-sm"
                    />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                {categoriesLoading ? (
                  <div className="px-4 pb-4 space-y-2">
                    {[1, 2, 3].map((i) => (<Skeleton key={i} className="h-10 w-full" />))}
                  </div>
                ) : filteredCats?.length === 0 ? (
                  <div className="text-center py-8 px-4">
                    <p className="text-muted-foreground text-sm mb-2">{otherPaymentsSearchQuery ? "No categories match your search" : "No payment categories created yet"}</p>
                    <Button size="sm" onClick={() => { setEditingCategory(null); setCategoryDialogOpen(true); }}>
                      <Plus className="h-3.5 w-3.5 mr-1" />

                      {translatePage("Create Category")}
                    </Button>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="py-2">{translatePage("Category Name")}</TableHead>
                        <TableHead className="py-2 text-right">{translatePage("Default Amount")}</TableHead>
                        <TableHead className="py-2 hidden md:table-cell">{translatePage("Grades")}</TableHead>
                        <TableHead className="py-2 text-center">{translatePage("Per Term")}</TableHead>
                        <TableHead className="py-2 text-center">{translatePage("Status")}</TableHead>
                        <TableHead className="py-2 text-right">{translatePage("Actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCats?.map((category: OtherPaymentCategory) => (
                        <TableRow key={category.id}>
                          <TableCell className="py-2">
                            <div>
                              <span className="font-medium">{category.name}</span>
                              {category.description && (
                                <p className="text-xs text-muted-foreground truncate max-w-[150px]">{category.description}</p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-2 text-right font-medium">{formatCurrency(category.amount)}</TableCell>
                          <TableCell className="py-2 hidden md:table-cell">
                            {category.grade_amounts && category.grade_amounts.length > 0 ? (
                              <Badge variant="outline" className="text-xs">
                                {category.grade_amounts.length}  {translatePage("grade")}{category.grade_amounts.length > 1 ? "s" : ""}  {translatePage("custom")}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">{translatePage("All grades same")}</span>
                            )}
                          </TableCell>
                          <TableCell className="py-2 text-center">
                            <Badge variant={category.is_per_term ? "default" : "outline"}>{category.is_per_term ? "Yes" : "No"}</Badge>
                          </TableCell>
                          <TableCell className="py-2 text-center">
                            <Badge variant={category.is_active ? "default" : "secondary"}>{category.is_active ? "Active" : "Inactive"}</Badge>
                          </TableCell>
                          <TableCell className="py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => { setEditingCategory(category); setCategoryDialogOpen(true); }}>
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleToggleCategory(category)}>
                                {category.is_active ? <ToggleRight className="h-3.5 w-3.5 text-foreground" /> : <ToggleLeft className="h-3.5 w-3.5 text-muted-foreground" />}
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                                onClick={() => handleDeleteCategory(category.id)}
                                disabled={deletingCategoryId === category.id}
                              >
                                {deletingCategoryId === category.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>

            <OtherPaymentCategoryDialog
              open={categoryDialogOpen}
              onOpenChange={setCategoryDialogOpen}
              category={editingCategory}
              onSave={handleSaveCategory}
            />
          </div>
        );

      case "transport":
        const activeRoutes = transportRoutes?.filter(r => r.is_active).length || 0;
        
        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">{translatePage("Routes")}</h2>
                <p className="text-sm text-muted-foreground">{translatePage("Define bus routes with pickup points for learners who use school transport")}</p>
              </div>
              <Button size="sm" className="h-8" onClick={() => { setEditingRoute(null); setTransportRouteDialogOpen(true); }}>
                <Plus className="mr-1 h-3.5 w-3.5" />

                {translatePage("Create Route")}
              </Button>
            </div>

            {/* Summary Cards */}
            <div className="grid gap-3 sm:grid-cols-3">
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <Bus className="h-5 w-5 text-orange-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Total Routes")}</p>
                    <p className="text-sm font-bold">{transportRoutesLoading ? "..." : transportRoutes?.length || 0}</p>
                  </div>
                </div>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <ToggleRight className="h-5 w-5 text-muted-foreground" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Active Routes")}</p>
                    <p className="text-sm font-bold">{transportRoutesLoading ? "..." : activeRoutes}</p>
                  </div>
                </div>
              </Card>
              <Card className="p-4">
                <div className="flex items-center gap-3">
                  <Users className="h-5 w-5 text-amber-500" />
                  <div>
                    <p className="text-xs text-muted-foreground">{translatePage("Pickup Points")}</p>
                    <p className="text-sm font-bold">
                      {transportRoutesLoading ? "..." : transportRoutes?.reduce((sum, r) => sum + (r.pickup_points?.length || 0), 0) || 0}
                    </p>
                  </div>
                </div>
              </Card>
            </div>

            {/* Routes Table */}
            <Card>
              <CardHeader className="py-4">
                <CardTitle className="text-base font-medium">{translatePage("Bus Routes")}</CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                {transportRoutesLoading ? (
                  <div className="px-4 pb-4 space-y-2">
                    {[1, 2, 3].map((i) => (<Skeleton key={i} className="h-10 w-full" />))}
                  </div>
                ) : transportRoutes?.length === 0 ? (
                  <div className="text-center py-8 px-4">
                    <p className="text-muted-foreground text-sm mb-2">{translatePage("No routes created yet")}</p>
                    <Button size="sm" onClick={() => { setEditingRoute(null); setTransportRouteDialogOpen(true); }}>
                      <Plus className="h-3.5 w-3.5 mr-1" />

                      {translatePage("Create Route")}
                    </Button>
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead className="py-2">{translatePage("Route Name")}</TableHead>
                        <TableHead className="py-2 hidden md:table-cell">{translatePage("Pickup Points")}</TableHead>
                        <TableHead className="py-2 text-right">{translatePage("Fee Amount")}</TableHead>
                        <TableHead className="py-2 text-center">{translatePage("Status")}</TableHead>
                        <TableHead className="py-2 text-right">{translatePage("Actions")}</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {transportRoutes?.map((route: TransportRoute) => (
                        <TableRow key={route.id}>
                          <TableCell className="py-2">
                            <div>
                              <span className="font-medium">{route.name}</span>
                              {route.description && (
                                <p className="text-xs text-muted-foreground truncate max-w-[150px]">{route.description}</p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="py-2 hidden md:table-cell">
                            {route.pickup_points && route.pickup_points.length > 0 ? (
                              <div className="flex flex-wrap gap-1">
                                {route.pickup_points.slice(0, 3).map((point, idx) => (
                                  <Badge key={idx} variant="outline" className="text-xs">{point}</Badge>
                                ))}
                                {route.pickup_points.length > 3 && (
                                  <Badge variant="secondary" className="text-xs">+{route.pickup_points.length - 3}  {translatePage("more")}</Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">{translatePage("No pickup points")}</span>
                            )}
                          </TableCell>
                          <TableCell className="py-2 text-right font-medium">{formatCurrency(route.fee_amount)}</TableCell>
                          <TableCell className="py-2 text-center">
                            <Badge variant={route.is_active ? "default" : "secondary"}>{route.is_active ? "Active" : "Inactive"}</Badge>
                          </TableCell>
                          <TableCell className="py-2 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => { setEditingRoute(route); setTransportRouteDialogOpen(true); }}>
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-destructive hover:text-destructive"
                                onClick={() => deleteRoute(route.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </div>
        );

      default:
        return null;
    }
  };

  const pageContent = (
    <>
      <div className="space-y-6">
        {/* Finance Layout - Top Navigation + Content */}
        <div className="space-y-4">
          {!hideNavigation && (
            <Card className={cn("sticky z-10 w-full", embedded ? "top-16" : "top-0")}>
              <CardContent className="p-2 overflow-x-auto">
                <nav className="flex min-w-max items-center gap-1">
                  {financeNav.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => handleSectionChange(item.id)}
                      className={cn(
                        "flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap",
                        activeSection === item.id
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <item.icon
                        className={cn(
                          "h-5 w-5",
                          activeSection === item.id ? "text-primary-foreground" : "text-muted-foreground"
                        )}
                      />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </nav>
              </CardContent>
            </Card>
          )}

          {/* Finance Content */}
          <div className="min-w-0">
            {renderContent()}
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <RecordPaymentDialog
        open={paymentDialogOpen}
        onOpenChange={(open) => { 
          setPaymentDialogOpen(open); 
          if (!open) setSelectedInvoice(null);
        }}
        invoice={selectedInvoice}
        onSuccess={handlePaymentSuccess}
      />

      <GenerateInvoicesDialog open={generateDialogOpen} onOpenChange={setGenerateDialogOpen} onGenerate={handleGenerateInvoices} />

      <MpesaPaymentDialog
        open={mpesaDialogOpen}
        onOpenChange={setMpesaDialogOpen}
        invoiceId={mpesaInvoice?.id}
        learnerId={mpesaInvoice?.learner_id}
        amount={mpesaInvoice?.balance_due}
      />

      <TransportRouteDialog
        open={transportRouteDialogOpen}
        onOpenChange={setTransportRouteDialogOpen}
        route={editingRoute}
        onSuccess={() => {
          setEditingRoute(null);
        }}
      />

      <AlertDialog open={cancelDialogOpen} onOpenChange={setCancelDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{translatePage("Cancel Invoice")}</AlertDialogTitle>
            <AlertDialogDescription>{translatePage("Cancel invoice")} {invoiceToCancel?.invoice_number}?</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2">
            <Label>{translatePage("Reason")}</Label>
            <Textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} placeholder={translatePage("Enter reason...")} />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>{translatePage("Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCancelInvoice}>{translatePage("Confirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={deleteInvoiceDialogOpen} onOpenChange={setDeleteInvoiceDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{translatePage("Delete Invoice Permanently")}</AlertDialogTitle>
            <AlertDialogDescription>

              {translatePage("This will permanently delete invoice")} <strong>{invoiceToDelete?.invoice_number}</strong>  {translatePage("along with all linked payments and line items. This action cannot be undone.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setInvoiceToDelete(null)}>{translatePage("Keep")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDeleteInvoice}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >

              {translatePage("Delete Permanently")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );

  return embedded ? pageContent : <DashboardLayout>{pageContent}</DashboardLayout>;
};

export default FeeManagement;
