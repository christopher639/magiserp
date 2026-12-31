import { useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export function useFeePayments() {
  const { t } = useLanguage();
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  const fetchPayments = async () => {
    try {
      setLoading(true);
      const { data, error } = await azureApi
        .from("fee_payments")
        .select(`
          *,
          learner:learners(
            admission_number,
            first_name,
            last_name,
            current_grade:grades(name)
          )
        `)
        .order("payment_date", { ascending: false });

      if (error) throw error;
      setPayments(data || []);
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

  useEffect(() => {
    fetchPayments();
  }, []);

  const addPayment = async (paymentData: any) => {
    try {
      const { data, error } = await azureApi
        .from("fee_payments")
        .insert([paymentData])
        .select()
        .single();

      if (error) throw error;
      
      toast({
        title: t("Success"),
        description: t("Payment recorded successfully"),
      });
      
      fetchPayments();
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

  return { payments, loading, fetchPayments, addPayment };
}
