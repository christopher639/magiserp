import { useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { sendAdminNotificationSms } from "@/utils/adminNotificationSms";
import { useLanguage } from "@/contexts/LanguageContext";

export function useTransactions(invoiceId?: string, learnerId?: string) {
  const { t } = useLanguage();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchTransactions = async () => {
    try {
      setLoading(true);
      let query = azureApi
        .from("fee_transactions")
        .select(`
          *,
          learner:learners(
            admission_number,
            first_name,
            last_name
          ),
          invoice:student_invoices(
            invoice_number,
            academic_year,
            term
          )
        `)
        .order("payment_date", { ascending: false });

      if (invoiceId) {
        query = query.eq("invoice_id", invoiceId);
      }

      if (learnerId) {
        query = query.eq("learner_id", learnerId);
      }

      const { data, error } = await query;

      if (error) throw error;
      setTransactions(data || []);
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

  const recordPayment = async (paymentData: {
    invoice_id: string;
    learner_id: string;
    amount_paid: number;
    payment_method: string;
    payment_date: string;
    reference_number?: string;
    notes?: string;
  }) => {
    try {
      const user = await azureApi.auth.getUser();
      
      const { data, error } = await azureApi
        .from("fee_transactions")
        .insert([
          {
            ...paymentData,
            recorded_by: user.data.user?.id,
            transaction_number: await generateTransactionNumber(),
          },
        ])
        .select()
        .single();

      if (error) throw error;

      toast({
        title: t("Success"),
        description: t("Payment recorded successfully"),
      });

      // Send admin notification SMS
      sendAdminNotificationSms(
        "fee_payment",
        `Fee payment recorded: KES ${paymentData.amount_paid.toLocaleString()} via ${paymentData.payment_method}`
      );

      fetchTransactions();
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

  const generateTransactionNumber = async (): Promise<string> => {
    const { data, error } = await azureApi.rpc("generate_transaction_number");
    if (error) throw error;
    return data;
  };

  useEffect(() => {
    fetchTransactions();
  }, [invoiceId, learnerId]);

  return {
    transactions,
    loading,
    fetchTransactions,
    recordPayment,
  };
}
