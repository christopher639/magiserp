import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Search, Trash2, User, Percent } from "lucide-react";
import { useDiscountSettings } from "@/hooks/useDiscountSettings";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { formatCurrency } from "@/lib/currency";
import { recalculateLearnerInvoiceDiscounts } from "@/lib/learnerDiscounts";
import { useLanguage } from "@/contexts/LanguageContext";

interface DiscountSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface LearnerDiscount {
  id: string;
  learner_id: string;
  discount_percentage: number;
  discount_reason: string;
  is_active: boolean;
  applies_to_year: string | null;
  applies_to_term: string | null;
  learner?: {
    admission_number: string;
    first_name: string;
    last_name: string;
  };
}

export function DiscountSettingsDialog({ open, onOpenChange }: DiscountSettingsDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const { settings, loading, updateSettings } = useDiscountSettings();
  const { academicYears: years, currentYear } = useAcademicYears();
  
  // Global discount settings
  const [siblingDiscountEnabled, setSiblingDiscountEnabled] = useState(false);
  const [siblingDiscountPercent, setSiblingDiscountPercent] = useState("0");
  
  const [earlyPaymentEnabled, setEarlyPaymentEnabled] = useState(false);
  const [earlyPaymentPercent, setEarlyPaymentPercent] = useState("0");
  const [earlyPaymentDays, setEarlyPaymentDays] = useState("14");
  
  const [bursaryEnabled, setBursaryEnabled] = useState(false);

  // Individual learner discount
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [searching, setSearching] = useState(false);
  const [selectedLearner, setSelectedLearner] = useState<any>(null);
  const [discountAmount, setDiscountAmount] = useState("");
  const [discountPeriodYear, setDiscountPeriodYear] = useState("all");
  const [discountPeriodTerm, setDiscountPeriodTerm] = useState("all");
  const [discountReason, setDiscountReason] = useState("");
  const [savingDiscount, setSavingDiscount] = useState(false);
  
  // Existing learner discounts
  const [learnerDiscounts, setLearnerDiscounts] = useState<LearnerDiscount[]>([]);
  const [loadingDiscounts, setLoadingDiscounts] = useState(false);

  // Load existing settings
  useEffect(() => {
    if (settings.length > 0) {
      const siblingSetting = settings.find(s => s.discount_type === 'sibling');
      if (siblingSetting) {
        setSiblingDiscountEnabled(siblingSetting.is_enabled);
        setSiblingDiscountPercent(siblingSetting.percentage.toString());
      }

      const earlyPaymentSetting = settings.find(s => s.discount_type === 'early_payment');
      if (earlyPaymentSetting) {
        setEarlyPaymentEnabled(earlyPaymentSetting.is_enabled);
        setEarlyPaymentPercent(earlyPaymentSetting.percentage.toString());
      }

      const earlyPaymentDaysSetting = settings.find(s => s.discount_type === 'early_payment_days');
      if (earlyPaymentDaysSetting) {
        setEarlyPaymentDays(earlyPaymentDaysSetting.percentage.toString());
      }

      const bursarySetting = settings.find(s => s.discount_type === 'bursary');
      if (bursarySetting) {
        setBursaryEnabled(bursarySetting.is_enabled);
      }
    }
  }, [settings]);

  // Load existing learner discounts
  useEffect(() => {
    if (open) {
      fetchLearnerDiscounts();
    }
  }, [open]);

  const fetchLearnerDiscounts = async () => {
    setLoadingDiscounts(true);
    try {
      const { data, error } = await azureApi
        .from("learner_discounts")
        .select(`
          *,
          learner:learners(admission_number, first_name, last_name)
        `)
        .order("created_at", { ascending: false });

      if (error) throw error;
      setLearnerDiscounts(data || []);
    } catch (error) {
      console.error("Error fetching learner discounts:", error);
    } finally {
      setLoadingDiscounts(false);
    }
  };

  const handleSearch = async () => {
    if (!searchQuery.trim()) return;
    
    setSearching(true);
    try {
      const { data, error } = await azureApi
        .from("learners")
        .select("id, admission_number, first_name, last_name, current_grade:grades(name)")
        .or(`admission_number.ilike.%${searchQuery}%,first_name.ilike.%${searchQuery}%,last_name.ilike.%${searchQuery}%`)
        .eq("status", "active")
        .limit(10);

      if (error) throw error;
      setSearchResults(data || []);
    } catch (error) {
      console.error("Error searching learners:", error);
    } finally {
      setSearching(false);
    }
  };

  const handleSaveGlobalSettings = async () => {
    const updates = [
      {
        discount_type: 'sibling',
        percentage: parseFloat(siblingDiscountPercent),
        is_enabled: siblingDiscountEnabled,
      },
      {
        discount_type: 'early_payment',
        percentage: parseFloat(earlyPaymentPercent),
        is_enabled: earlyPaymentEnabled,
      },
      {
        discount_type: 'early_payment_days',
        percentage: parseFloat(earlyPaymentDays),
        is_enabled: earlyPaymentEnabled,
      },
      {
        discount_type: 'bursary',
        percentage: 0,
        is_enabled: bursaryEnabled,
      },
    ];

    const success = await updateSettings(updates);
    if (success) {
      toast({ title: t("Settings saved successfully") });
    }
  };

  const handleAddLearnerDiscount = async () => {
    if (!selectedLearner || !discountAmount || !discountReason) {
      toast({
        title: t("Missing information"),
        description: t("Please select a learner, enter discount amount and reason"),
        variant: "destructive",
      });
      return;
    }

    const discountPercentage = parseFloat(discountAmount);
    if (isNaN(discountPercentage) || discountPercentage <= 0 || discountPercentage > 100) {
      toast({
        title: t("Invalid discount"),
        description: t("Discount must be between 1 and 100 percent"),
        variant: "destructive",
      });
      return;
    }
    if (discountPeriodTerm !== "all" && discountPeriodYear === "all") {
      toast({
        title: t("Year required"),
        description: t("Select an academic year when applying discount to a specific term"),
        variant: "destructive",
      });
      return;
    }

    setSavingDiscount(true);
    try {
      // Check if learner already has a discount
      const { data: existing } = await azureApi
        .from("learner_discounts")
        .select("id")
        .eq("learner_id", selectedLearner.id)
        .maybeSingle();

      if (existing) {
        // Update existing discount
        const { error } = await azureApi
          .from("learner_discounts")
          .update({
            discount_percentage: discountPercentage,
            discount_reason: discountReason,
            applies_to_year: discountPeriodYear === "all" ? null : discountPeriodYear,
            applies_to_term: discountPeriodTerm === "all" ? null : discountPeriodTerm,
            is_active: true,
          })
          .eq("id", existing.id);

        if (error) throw error;
        await recalculateLearnerInvoiceDiscounts(selectedLearner.id);
        toast({ title: t("Discount updated successfully") });
      } else {
        // Create new discount
        const { error } = await azureApi
          .from("learner_discounts")
          .insert({
            learner_id: selectedLearner.id,
            discount_percentage: discountPercentage,
            discount_reason: discountReason,
            applies_to_year: discountPeriodYear === "all" ? null : discountPeriodYear,
            applies_to_term: discountPeriodTerm === "all" ? null : discountPeriodTerm,
            is_active: true,
          });

        if (error) throw error;
        await recalculateLearnerInvoiceDiscounts(selectedLearner.id);
        toast({ title: t("Discount added successfully") });
      }

      // Reset form
      setSelectedLearner(null);
      setDiscountAmount("");
      setDiscountReason("");
      setDiscountPeriodYear("all");
      setDiscountPeriodTerm("all");
      setSearchQuery("");
      setSearchResults([]);
      fetchLearnerDiscounts();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSavingDiscount(false);
    }
  };

  const handleRemoveDiscount = async (discountId: string) => {
    if (!confirm(t("Are you sure you want to remove this discount?"))) return;

    try {
      const { error } = await azureApi
        .from("learner_discounts")
        .delete()
        .eq("id", discountId);

      if (error) throw error;
      const target = learnerDiscounts.find((d) => d.id === discountId);
      if (target?.learner_id) {
        await recalculateLearnerInvoiceDiscounts(target.learner_id);
      }
      toast({ title: t("Discount removed") });
      fetchLearnerDiscounts();
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    }
  };

  const handleToggleDiscount = async (discount: LearnerDiscount) => {
    try {
      const { error } = await azureApi
        .from("learner_discounts")
        .update({ is_active: !discount.is_active })
        .eq("id", discount.id);

      if (error) throw error;
      await recalculateLearnerInvoiceDiscounts(discount.learner_id);
      fetchLearnerDiscounts();
    } catch (error: any) {
      toast({ title: t("Error"), description: error.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Fee Discount Settings")}</DialogTitle>
          <DialogDescription>

            {t("Configure automatic fee discounts and individual learner discounts")}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="individual" className="w-full">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="individual">{t("Individual Learner")}</TabsTrigger>
            <TabsTrigger value="global">{t("Global Settings")}</TabsTrigger>
          </TabsList>

          <TabsContent value="individual" className="space-y-4 mt-4">
            {/* Add New Discount */}
            <div className="p-4 border rounded-lg space-y-4">
              <h4 className="font-semibold flex items-center gap-2">
                <Percent className="h-4 w-4" />

                {t("Add Individual Discount")}
              </h4>

              {/* Search Learner */}
              <div className="space-y-2">
                <Label>{t("Search Learner (by admission number or name)")}</Label>
                <div className="flex gap-2">
                  <Input
                    placeholder={t("Enter admission number or name...")}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  />
                  <Button onClick={handleSearch} disabled={searching} variant="secondary">
                    {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  </Button>
                </div>

                {/* Search Results */}
                {searchResults.length > 0 && !selectedLearner && (
                  <div className="border rounded-lg max-h-40 overflow-y-auto">
                    {searchResults.map((learner) => (
                      <div
                        key={learner.id}
                        className="p-2 hover:bg-muted cursor-pointer flex items-center justify-between border-b last:border-0"
                        onClick={() => {
                          setSelectedLearner(learner);
                          setSearchResults([]);
                        }}
                      >
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-muted-foreground" />
                          <span className="font-medium">{learner.first_name} {learner.last_name}</span>
                          <Badge variant="outline" className="text-xs">{learner.admission_number}</Badge>
                        </div>
                        <span className="text-xs text-muted-foreground">{learner.current_grade?.name}</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Selected Learner */}
                {selectedLearner && (
                  <div className="flex items-center justify-between p-2 bg-primary/10 rounded-lg">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4" />
                      <span className="font-medium">{selectedLearner.first_name} {selectedLearner.last_name}</span>
                      <Badge variant="outline">{selectedLearner.admission_number}</Badge>
                    </div>
                    <Button variant="ghost" size="sm" onClick={() => setSelectedLearner(null)}>

                      {t("Change")}
                    </Button>
                  </div>
                )}
              </div>

              {selectedLearner && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>{t("Discount Percentage (%)")}</Label>
                      <Input
                        type="number"
                        min="1"
                        max="100"
                        value={discountAmount}
                        onChange={(e) => setDiscountAmount(e.target.value)}
                        placeholder={t("e.g., 10")}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>{t("Applies To Year")}</Label>
                      <Select
                        value={discountPeriodYear}
                        onValueChange={(value) => {
                          setDiscountPeriodYear(value);
                          if (value === "all") setDiscountPeriodTerm("all");
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="all">{t("All Years (Permanent)")}</SelectItem>
                          {years.map((year) => (
                            <SelectItem key={year.id} value={year.year}>{year.year}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("Applies To Term")}</Label>
                    <Select
                      value={discountPeriodTerm}
                      onValueChange={setDiscountPeriodTerm}
                      disabled={discountPeriodYear === "all"}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{t("All Terms")}</SelectItem>
                        <SelectItem value="term_1">{t("Term 1")}</SelectItem>
                        <SelectItem value="term_2">{t("Term 2")}</SelectItem>
                        <SelectItem value="term_3">{t("Term 3")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>{t("Reason for Discount")}</Label>
                    <Input
                      value={discountReason}
                      onChange={(e) => setDiscountReason(e.target.value)}
                      placeholder={t("e.g., Scholarship, Financial hardship, Special arrangement")}
                    />
                  </div>

                  <Button 
                    onClick={handleAddLearnerDiscount} 
                    disabled={savingDiscount}
                    className="w-full"
                  >
                    {savingDiscount ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}

                    {t("Apply Discount")}
                  </Button>
                </>
              )}
            </div>

            {/* Existing Discounts */}
            <div className="space-y-2">
              <h4 className="font-semibold">{t("Active Individual Discounts")}</h4>
              {loadingDiscounts ? (
                <div className="flex justify-center py-4">
                  <Loader2 className="h-5 w-5 animate-spin" />
                </div>
              ) : learnerDiscounts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">{t("No individual discounts set")}</p>
              ) : (
                <div className="space-y-2 max-h-60 overflow-y-auto">
                  {learnerDiscounts.map((discount) => (
                    <div key={discount.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium">
                            {discount.learner?.first_name} {discount.learner?.last_name}
                          </span>
                          <Badge variant="outline" className="text-xs">
                            {discount.learner?.admission_number}
                          </Badge>
                          <Badge variant={discount.is_active ? "default" : "secondary"}>
                            {discount.discount_percentage}%
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-1">
                          {discount.discount_reason} � {discount.applies_to_year || "All Years"}{discount.applies_to_term ? ` (${discount.applies_to_term.replace("_", " ").toUpperCase()})` : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={discount.is_active}
                          onCheckedChange={() => handleToggleDiscount(discount)}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleRemoveDiscount(discount.id)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </TabsContent>

          <TabsContent value="global" className="space-y-6 mt-4">
            {/* Sibling Discount */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-base font-semibold">{t("Sibling Discount")}</Label>
                  <p className="text-sm text-muted-foreground">

                    {t("Discount for families with multiple children enrolled")}
                  </p>
                </div>
                <Switch
                  checked={siblingDiscountEnabled}
                  onCheckedChange={setSiblingDiscountEnabled}
                />
              </div>
              {siblingDiscountEnabled && (
                <div className="space-y-2 pl-4">
                  <Label htmlFor="siblingDiscount">{t("Discount Percentage")}</Label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="siblingDiscount"
                      type="number"
                      value={siblingDiscountPercent}
                      onChange={(e) => setSiblingDiscountPercent(e.target.value)}
                      min="0"
                      max="100"
                      className="w-24"
                    />
                    <span className="text-sm text-muted-foreground">%</span>
                  </div>
                  <p className="text-xs text-muted-foreground">

                    {t("Applied to 2nd child and onwards")}
                  </p>
                </div>
              )}
            </div>

            <Separator />

            {/* Early Payment Discount */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-base font-semibold">{t("Early Payment Discount")}</Label>
                  <p className="text-sm text-muted-foreground">

                    {t("Discount for paying fees early in the term")}
                  </p>
                </div>
                <Switch
                  checked={earlyPaymentEnabled}
                  onCheckedChange={setEarlyPaymentEnabled}
                />
              </div>
              {earlyPaymentEnabled && (
                <div className="space-y-3 pl-4">
                  <div className="space-y-2">
                    <Label htmlFor="earlyDiscount">{t("Discount Percentage")}</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="earlyDiscount"
                        type="number"
                        value={earlyPaymentPercent}
                        onChange={(e) => setEarlyPaymentPercent(e.target.value)}
                        min="0"
                        max="100"
                        className="w-24"
                      />
                      <span className="text-sm text-muted-foreground">%</span>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="earlyDays">{t("Early Payment Window")}</Label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="earlyDays"
                        type="number"
                        value={earlyPaymentDays}
                        onChange={(e) => setEarlyPaymentDays(e.target.value)}
                        min="1"
                        max="60"
                        className="w-24"
                      />
                      <span className="text-sm text-muted-foreground">{t("days from term start")}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <Separator />

            {/* Bursary Support */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-base font-semibold">{t("Bursary Support")}</Label>
                  <p className="text-sm text-muted-foreground">

                    {t("Enable individual discount assignments for needy learners")}
                  </p>
                </div>
                <Switch
                  checked={bursaryEnabled}
                  onCheckedChange={setBursaryEnabled}
                />
              </div>
            </div>

            <Button onClick={handleSaveGlobalSettings} disabled={loading} className="w-full">
              {loading ? "Saving..." : "Save Global Settings"}
            </Button>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>

            {t("Close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

