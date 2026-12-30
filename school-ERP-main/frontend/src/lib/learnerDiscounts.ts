import { azureApi } from "@/integrations/azure/client";

type LearnerDiscountRecord = {
  discount_percentage: number;
  discount_reason: string;
  is_active: boolean | null;
  applies_to_year: string | null;
  applies_to_term: string | null;
};

type LearnerInvoiceRecord = {
  id: string;
  academic_year: string;
  term: string;
  total_amount: number;
  amount_paid: number | null;
  discount_amount: number | null;
  discount_reason: string | null;
};

const roundMoney = (value: number) => Math.round(value * 100) / 100;

export async function recalculateLearnerInvoiceDiscounts(learnerId: string) {
  if (!learnerId) return 0;

  const { data: discountData, error: discountError } = await azureApi
    .from("learner_discounts")
    .select("discount_percentage, discount_reason, is_active, applies_to_year, applies_to_term")
    .eq("learner_id", learnerId)
    .maybeSingle();

  if (discountError) throw discountError;

  const discount = (discountData as LearnerDiscountRecord | null) || null;

  const { data: invoiceData, error: invoiceError } = await azureApi
    .from("student_invoices")
    .select("id, academic_year, term, total_amount, amount_paid, discount_amount, discount_reason")
    .eq("learner_id", learnerId)
    .neq("status", "cancelled");

  if (invoiceError) throw invoiceError;

  const invoices = (invoiceData as LearnerInvoiceRecord[] | null) || [];
  if (invoices.length === 0) return 0;

  let updatedCount = 0;

  for (const invoice of invoices) {
    const matchesYear =
      !discount?.applies_to_year || discount.applies_to_year === invoice.academic_year;
    const matchesTerm =
      !discount?.applies_to_term || discount.applies_to_term === invoice.term;
    const appliesToInvoice = Boolean(discount?.is_active) && matchesYear && matchesTerm;

    const nextDiscountAmount = appliesToInvoice
      ? roundMoney(Number(invoice.total_amount) * (Number(discount?.discount_percentage || 0) / 100))
      : 0;

    const nextDiscountReason = appliesToInvoice
      ? `Individual Discount: ${discount?.discount_reason || "Discount applied"}`
      : null;

    const nextBalanceDue = roundMoney(
      Number(invoice.total_amount) - nextDiscountAmount - Number(invoice.amount_paid || 0),
    );

    const currentDiscountAmount = Number(invoice.discount_amount || 0);
    const currentReason = invoice.discount_reason || null;

    const changed =
      currentDiscountAmount !== nextDiscountAmount ||
      currentReason !== nextDiscountReason;

    if (!changed) continue;

    const { error: updateError } = await azureApi
      .from("student_invoices")
      .update({
        discount_amount: nextDiscountAmount,
        discount_reason: nextDiscountReason,
        balance_due: nextBalanceDue,
        updated_at: new Date().toISOString(),
      })
      .eq("id", invoice.id);

    if (updateError) throw updateError;
    updatedCount += 1;
  }

  return updatedCount;
}
