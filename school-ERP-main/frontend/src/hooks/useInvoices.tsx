import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

const fetchInvoicesData = async (learnerId?: string) => {
  let query = azureApi
    .from("student_invoices")
    .select(`
      *,
      learner:learners(
        admission_number,
        first_name,
        last_name
      ),
      grade:grades(name),
      stream:streams(name),
      line_items:invoice_line_items(*)
    `)
    .order("issue_date", { ascending: false });

  if (learnerId) {
    query = query.eq("learner_id", learnerId);
  }

  const { data, error } = await query;

  if (error) throw error;
  return data || [];
};

export function useInvoices(learnerId?: string) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: invoices = [], isLoading: loading, refetch } = useQuery({
    queryKey: ['invoices', learnerId],
    queryFn: () => fetchInvoicesData(learnerId),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
  });

  const generateInvoice = async (
    learnerId: string,
    gradeId: string,
    streamId: string,
    academicYear: string,
    term: "term_1" | "term_2" | "term_3"
  ) => {
    try {
      const { data, error } = await azureApi.rpc("generate_learner_invoice", {
        p_learner_id: learnerId,
        p_grade_id: gradeId,
        p_stream_id: streamId,
        p_academic_year: academicYear,
        p_term: term,
      });

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Invoice generated successfully"),
      });

      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      return data;
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const bulkGenerateInvoices = async (
    academicYear: string,
    term: "term_1" | "term_2" | "term_3",
    gradeId?: string
  ) => {
    try {
      const { data, error } = await azureApi.rpc("bulk_generate_term_invoices", {
        p_academic_year: academicYear,
        p_term: term,
        p_grade_id: gradeId || null,
      });

      if (error) throw error;

      const successCount = data?.filter((r: any) => r.success).length || 0;
      
      toast({
        title: t("Success"),
        description: `${t("Generated")} ${successCount} ${t("invoices successfully")}`,
      });

      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      return data;
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const cancelInvoice = async (invoiceId: string, reason: string) => {
    try {
      const { error } = await azureApi
        .from("student_invoices")
        .update({
          status: "cancelled",
          cancellation_reason: reason,
          cancelled_at: new Date().toISOString(),
          cancelled_by: (await azureApi.auth.getUser()).data.user?.id,
        })
        .eq("id", invoiceId);

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Invoice cancelled successfully"),
      });

      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const deleteInvoice = async (invoiceId: string) => {
    try {
      // Remove dependent fee transactions first (FK is RESTRICT)
      const { error: txError } = await azureApi
        .from("fee_transactions")
        .delete()
        .eq("invoice_id", invoiceId);
      if (txError) throw txError;

      // invoice_line_items will cascade automatically
      const { error } = await azureApi
        .from("student_invoices")
        .delete()
        .eq("id", invoiceId);

      if (error) throw error;

      toast({
        title: t("Invoice deleted"),
        description: t("The invoice and its payments have been permanently removed."),
      });

      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      queryClient.invalidateQueries({ queryKey: ['feeBalances'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      throw error;
    }
  };

  const deleteAllInvoices = async (filter?: { gradeId?: string; academicYear?: string; term?: "term_1" | "term_2" | "term_3" }) => {
    try {
      // Find target invoice IDs
      let q = azureApi.from("student_invoices").select("id");
      if (filter?.gradeId) q = q.eq("grade_id", filter.gradeId);
      if (filter?.academicYear) q = q.eq("academic_year", filter.academicYear);
      if (filter?.term) q = q.eq("term", filter.term);
      const { data: rows, error: selError } = await q;
      if (selError) throw selError;
      const ids = (rows || []).map((r) => r.id);
      if (ids.length === 0) {
        toast({ title: t("No invoices"), description: t("Nothing to delete.") });
        return 0;
      }

      // Remove dependent fee transactions first
      const { error: txError } = await azureApi
        .from("fee_transactions")
        .delete()
        .in("invoice_id", ids);
      if (txError) throw txError;

      const { error } = await azureApi
        .from("student_invoices")
        .delete()
        .in("id", ids);
      if (error) throw error;

      toast({
        title: t("Invoices deleted"),
        description: `${t("Permanently removed")} ${ids.length} ${t("invoice(s) and their payments.")}`,
      });

      queryClient.invalidateQueries({ queryKey: ['invoices'] });
      queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
      queryClient.invalidateQueries({ queryKey: ['feeBalances'] });
      queryClient.invalidateQueries({ queryKey: ['transactions'] });
      return ids.length;
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
      throw error;
    }
  };

  return {
    invoices,
    loading,
    fetchInvoices: refetch,
    generateInvoice,
    bulkGenerateInvoices,
    cancelInvoice,
    deleteInvoice,
    deleteAllInvoices,
  };
}
