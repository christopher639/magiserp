import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Percent, Info } from "lucide-react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { recalculateLearnerInvoiceDiscounts } from "@/lib/learnerDiscounts";
import { useLanguage } from "@/contexts/LanguageContext";

interface LearnerDiscountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learnerId: string;
  learnerName: string;
  onSuccess?: () => void;
}

export function LearnerDiscountDialog({ 
  open, 
  onOpenChange, 
  learnerId,
  learnerName,
  onSuccess 
}: LearnerDiscountDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { user } = useAuth();
  const { academicYears, currentYear } = useAcademicYears();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [existingDiscount, setExistingDiscount] = useState<any>(null);
  
  const [formData, setFormData] = useState({
    discount_percentage: "",
    discount_reason: "",
    is_active: true,
    applies_to_year: "all",
    applies_to_term: "all",
  });

  useEffect(() => {
    if (open && learnerId) {
      fetchExistingDiscount();
    }
  }, [open, learnerId]);

  const fetchExistingDiscount = async () => {
    setLoading(true);
    try {
      const { data, error } = await azureApi
        .from("learner_discounts")
        .select("*")
        .eq("learner_id", learnerId)
        .maybeSingle();

      if (error) throw error;
      
      if (data) {
        setExistingDiscount(data);
        setFormData({
          discount_percentage: data.discount_percentage.toString(),
          discount_reason: data.discount_reason || "",
          is_active: data.is_active,
          applies_to_year: data.applies_to_year || "all",
          applies_to_term: data.applies_to_term || "all",
        });
      } else {
        setExistingDiscount(null);
        setFormData({
          discount_percentage: "",
          discount_reason: "",
          is_active: true,
          applies_to_year: currentYear?.year || "all",
          applies_to_term: "all",
        });
      }
    } catch (error: any) {
      console.error("Error fetching discount:", error);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    const percentage = parseFloat(formData.discount_percentage);
    
    if (isNaN(percentage) || percentage < 0 || percentage > 100) {
      toast({
        title: t("Invalid discount"),
        description: t("Discount percentage must be between 0 and 100"),
        variant: "destructive",
      });
      return;
    }

    if (!formData.discount_reason.trim()) {
      toast({
        title: t("Reason required"),
        description: t("Please provide a reason for the discount"),
        variant: "destructive",
      });
      return;
    }

    const yearValue = formData.applies_to_year === "all" ? null : formData.applies_to_year;
    const termValue = formData.applies_to_term === "all" ? null : formData.applies_to_term;

    if (termValue && !yearValue) {
      toast({
        title: t("Year required"),
        description: t("Select an academic year when applying discount to a specific term"),
        variant: "destructive",
      });
      return;
    }

    setSaving(true);
    try {
      if (existingDiscount) {
        // Update existing discount
        const { error } = await azureApi
          .from("learner_discounts")
          .update({
            discount_percentage: percentage,
            discount_reason: formData.discount_reason,
            is_active: formData.is_active,
            applies_to_year: yearValue,
            applies_to_term: termValue,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existingDiscount.id);

        if (error) throw error;
        
        toast({
          title: t("Discount updated"),
          description: `Updated ${percentage}% discount for ${learnerName}`,
        });
      } else {
        // Create new discount
        const { error } = await azureApi
          .from("learner_discounts")
          .insert({
            learner_id: learnerId,
            discount_percentage: percentage,
            discount_reason: formData.discount_reason,
            is_active: formData.is_active,
            applies_to_year: yearValue,
            applies_to_term: termValue,
            created_by: user?.id,
          });

        if (error) throw error;
        
        toast({
          title: t("Discount created"),
          description: `Applied ${percentage}% discount for ${learnerName}`,
        });
      }

      await recalculateLearnerInvoiceDiscounts(learnerId);

      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleRemoveDiscount = async () => {
    if (!existingDiscount) return;
    
    if (!confirm(t("Are you sure you want to remove this learner's discount?"))) return;

    setSaving(true);
    try {
      const { error } = await azureApi
        .from("learner_discounts")
        .delete()
        .eq("id", existingDiscount.id);

      if (error) throw error;
      await recalculateLearnerInvoiceDiscounts(learnerId);
      
      toast({
        title: t("Discount removed"),
        description: `Removed discount for ${learnerName}`,
      });
      
      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Percent className="h-5 w-5" />

            {t("Individual Fee Discount")}
          </DialogTitle>
          <DialogDescription>

            {t("Set a unique fee discount for")} {learnerName}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-4">
            {existingDiscount && (
              <div className="flex items-center gap-2 p-3 bg-primary/10 rounded-lg">
                <Info className="h-4 w-4 text-primary" />
                <span className="text-sm">

                  {t("Current discount:")} <Badge variant="secondary">{existingDiscount.discount_percentage}%</Badge>
                </span>
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="discount_percentage">{t("Discount Percentage (%)")}</Label>
              <Input
                id="discount_percentage"
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={formData.discount_percentage}
                onChange={(e) => setFormData({ ...formData, discount_percentage: e.target.value })}
                placeholder={t("e.g., 10, 15, 25")}
                required
              />
              <p className="text-xs text-muted-foreground">

                {t("Enter a value between 0 and 100")}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="discount_reason">{t("Reason for Discount *")}</Label>
              <Textarea
                id="discount_reason"
                value={formData.discount_reason}
                onChange={(e) => setFormData({ ...formData, discount_reason: e.target.value })}
                placeholder={t("e.g., Scholarship recipient, Financial hardship, Special arrangement")}
                rows={3}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>{t("Apply To Year")}</Label>
                <Select
                  value={formData.applies_to_year}
                  onValueChange={(value) =>
                    setFormData((prev) => ({
                      ...prev,
                      applies_to_year: value,
                      applies_to_term: value === "all" ? "all" : prev.applies_to_term,
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("All years")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All Years")}</SelectItem>
                    {academicYears.map((year) => (
                      <SelectItem key={year.id} value={year.year}>
                        {year.year}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>{t("Apply To Term")}</Label>
                <Select
                  value={formData.applies_to_term}
                  onValueChange={(value) => setFormData((prev) => ({ ...prev, applies_to_term: value }))}
                  disabled={formData.applies_to_year === "all"}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("All terms")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("All Terms")}</SelectItem>
                    <SelectItem value="term_1">{t("Term 1")}</SelectItem>
                    <SelectItem value="term_2">{t("Term 2")}</SelectItem>
                    <SelectItem value="term_3">{t("Term 3")}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-between p-3 border rounded-lg">
              <div>
                <Label htmlFor="is_active">{t("Discount Active")}</Label>
                <p className="text-xs text-muted-foreground">

                  {t("When active, this discount applies to all future invoices")}
                </p>
              </div>
              <Switch
                id="is_active"
                checked={formData.is_active}
                onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
              />
            </div>

            <div className="p-3 bg-muted rounded-lg">
              <p className="text-sm text-muted-foreground">
                <strong>{t("Note:")}</strong>  {t("Discount scope can be all years, a specific year, or a specific term in a selected year.\n                Existing invoices are recalculated automatically after saving.")}
              </p>
            </div>

            <DialogFooter className="gap-2">
              {existingDiscount && (
                <Button
                  type="button"
                  variant="destructive"
                  onClick={handleRemoveDiscount}
                  disabled={saving}
                >

                  {t("Remove Discount")}
                </Button>
              )}
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>

                {t("Cancel")}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                    {t("Saving...")}
                  </>
                ) : existingDiscount ? (
                  "Update Discount"
                ) : (
                  "Apply Discount"
                )}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
