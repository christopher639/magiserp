import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { CalendarIcon, Loader2 } from "lucide-react";
import type { Database } from "@/integrations/azure/types";
import { format } from "date-fns";
import { cn } from "@/lib/utils";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLearners } from "@/hooks/useLearners";
import { useLanguage } from "@/contexts/LanguageContext";

interface OtherPaymentsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

const paymentTypes = [
  { value: "transport", label: "Transport Fees" },
  { value: "books", label: "Book Fees" },
  { value: "uniform", label: "Uniform Fees" },
  { value: "activity", label: "Activity Fees" },
  { value: "exam", label: "Exam Fees" },
  { value: "other", label: "Other" },
];

export function OtherPaymentsDialog({ open, onOpenChange, onSuccess }: OtherPaymentsDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { learners } = useLearners();
  const [loading, setLoading] = useState(false);
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [selectedLearner, setSelectedLearner] = useState<any>(null);
  const [paymentType, setPaymentType] = useState("");
  const [customType, setCustomType] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState<Date>(new Date());
  const [paymentMethod, setPaymentMethod] = useState("cash");
  const [referenceNumber, setReferenceNumber] = useState("");
  const [notes, setNotes] = useState("");

  const handleAdmissionSearch = () => {
    const learner = learners.find((l) => l.admission_number.toLowerCase() === admissionNumber.toLowerCase());
    if (learner) {
      setSelectedLearner(learner);
    } else {
      setSelectedLearner(null);
      toast({
        title: t("Learner not found"),
        description: t("No learner found with that admission number"),
        variant: "destructive",
      });
    }
  };

  const handleSubmit = async () => {
    if (!selectedLearner || !paymentType || !amount) {
      toast({
        title: t("Missing fields"),
        description: t("Please fill in all required fields"),
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const transactionNumber = `OTH-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
      const finalPaymentType = paymentType === "other" ? customType : paymentTypes.find((p) => p.value === paymentType)?.label;

      const { error } = await azureApi.from("other_payments").insert({
        learner_id: selectedLearner.id,
        payment_type: finalPaymentType,
        amount: parseFloat(amount),
        payment_date: format(paymentDate, "yyyy-MM-dd"),
        payment_method: paymentMethod,
        reference_number: referenceNumber || null,
        notes: notes || null,
        transaction_number: transactionNumber,
      });

      if (error) throw error;

      toast({
        title: t("Payment recorded"),
        description: `${finalPaymentType} payment of KSh ${parseFloat(amount).toLocaleString()} recorded successfully`,
      });

      // Reset form
      setAdmissionNumber("");
      setSelectedLearner(null);
      setPaymentType("");
      setCustomType("");
      setAmount("");
      setPaymentDate(new Date());
      setPaymentMethod("cash");
      setReferenceNumber("");
      setNotes("");

      onSuccess?.();
      onOpenChange(false);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{t("Record Other Payment")}</DialogTitle>
          <DialogDescription>{t("Record non-fee-structure payments like transport, books, uniforms, etc.")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Learner Selection */}
          <div className="space-y-2">
            <Label>{t("Admission Number *")}</Label>
            <div className="flex gap-2">
              <Input
                value={admissionNumber}
                onChange={(e) => setAdmissionNumber(e.target.value)}
                placeholder={t("Enter admission number")}
                onKeyDown={(e) => e.key === "Enter" && handleAdmissionSearch()}
              />
              <Button type="button" variant="secondary" onClick={handleAdmissionSearch}>

                {t("Find")}
              </Button>
            </div>
            {selectedLearner && (
              <div className="p-3 bg-muted rounded-lg text-sm">
                <p className="font-medium">
                  {selectedLearner.first_name} {selectedLearner.last_name}
                </p>
                <p className="text-muted-foreground">
                  {selectedLearner.current_grade?.name || "No grade"} • {selectedLearner.boarding_status?.replace("_", " ")}
                </p>
              </div>
            )}
          </div>

          {/* Payment Type */}
          <div className="space-y-2">
            <Label>{t("Payment Type *")}</Label>
            <Select value={paymentType} onValueChange={setPaymentType}>
              <SelectTrigger>
                <SelectValue placeholder={t("Select payment type")} />
              </SelectTrigger>
              <SelectContent>
                {paymentTypes.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {t(type.label)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {paymentType === "other" && (
              <Input
                value={customType}
                onChange={(e) => setCustomType(e.target.value)}
                placeholder={t("Specify payment type")}
                className="mt-2"
              />
            )}
          </div>

          {/* Amount */}
          <div className="space-y-2">
            <Label>{t("Amount (KSh) *")}</Label>
            <Input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder={t("Enter amount")}
              min="0"
              step="0.01"
            />
          </div>

          {/* Payment Date */}
          <div className="space-y-2">
            <Label>{t("Payment Date")}</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !paymentDate && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {paymentDate ? format(paymentDate, "PPP") : "Select date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0">
                <Calendar mode="single" selected={paymentDate} onSelect={(date) => date && setPaymentDate(date)} initialFocus />
              </PopoverContent>
            </Popover>
          </div>

          {/* Payment Method */}
          <div className="space-y-2">
            <Label>{t("Payment Method")}</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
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

          {/* Reference Number */}
          <div className="space-y-2">
            <Label>{t("Reference Number")}</Label>
            <Input
              value={referenceNumber}
              onChange={(e) => setReferenceNumber(e.target.value)}
              placeholder={t("Transaction/receipt reference")}
            />
          </div>

          {/* Notes */}
          <div className="space-y-2">
            <Label>{t("Notes")}</Label>
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder={t("Additional notes (optional)")} rows={2} />
          </div>

          {/* Submit */}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>

              {t("Cancel")}
            </Button>
            <Button onClick={handleSubmit} disabled={loading || !selectedLearner || !paymentType || !amount}>
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}

              {t("Record Payment")}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
