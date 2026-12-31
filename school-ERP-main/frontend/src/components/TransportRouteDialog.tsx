import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, X, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useTransportRoutes, TransportRoute } from "@/hooks/useTransportRoutes";
import { useLanguage } from "@/contexts/LanguageContext";

interface TransportRouteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  route?: TransportRoute | null;
  onSuccess?: () => void;
}

export function TransportRouteDialog({ open, onOpenChange, route, onSuccess }: TransportRouteDialogProps) {
  const { t } = useLanguage();
  const { addRoute, updateRoute } = useTransportRoutes();
  const [loading, setLoading] = useState(false);
  const [newPickupPoint, setNewPickupPoint] = useState("");
  
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    fee_amount: "0",
    pickup_points: [] as string[],
  });

  // Reset form when route changes or dialog opens
  useEffect(() => {
    if (open) {
      if (route) {
        setFormData({
          name: route.name || "",
          description: route.description || "",
          fee_amount: route.fee_amount?.toString() || "0",
          pickup_points: route.pickup_points || [],
        });
      } else {
        setFormData({
          name: "",
          description: "",
          fee_amount: "0",
          pickup_points: [],
        });
      }
      setNewPickupPoint("");
    }
  }, [open, route]);

  const handleAddPickupPoint = () => {
    if (newPickupPoint.trim() && !formData.pickup_points.includes(newPickupPoint.trim())) {
      setFormData({
        ...formData,
        pickup_points: [...formData.pickup_points, newPickupPoint.trim()],
      });
      setNewPickupPoint("");
    }
  };

  const handleRemovePickupPoint = (point: string) => {
    setFormData({
      ...formData,
      pickup_points: formData.pickup_points.filter(p => p !== point),
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.name.trim()) {
      return;
    }

    setLoading(true);
    try {
      const routeData = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        fee_amount: parseFloat(formData.fee_amount) || 0,
        pickup_points: formData.pickup_points,
      };

      if (route) {
        updateRoute({ id: route.id, ...routeData });
      } else {
        addRoute(routeData);
      }
      
      onOpenChange(false);
      if (onSuccess) onSuccess();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-md max-h-[90vh] flex flex-col p-4 sm:p-6">
        <DialogHeader className="pb-2">
          <DialogTitle className="text-base sm:text-lg">{route ? "Edit Route" : "Add Route"}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0 space-y-3 sm:space-y-4 overflow-y-auto">
          <div className="space-y-1.5">
            <Label htmlFor="name" className="text-sm">{t("Route Name *")}</Label>
            <Input
              id="name"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder={t("e.g., Westlands Route")}
              className="h-9"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="description" className="text-sm">{t("Description")}</Label>
            <Textarea
              id="description"
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder={t("Optional description")}
              rows={2}
              className="min-h-[60px] resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="fee_amount" className="text-sm">{t("Transport Fee (per term)")}</Label>
            <Input
              id="fee_amount"
              type="number"
              min="0"
              step="0.01"
              value={formData.fee_amount}
              onChange={(e) => setFormData({ ...formData, fee_amount: e.target.value })}
              placeholder="0.00"
              className="h-9"
            />
          </div>

          <div className="space-y-1.5">
            <Label className="text-sm">{t("Pickup Points")}</Label>
            <div className="flex gap-2">
              <Input
                value={newPickupPoint}
                onChange={(e) => setNewPickupPoint(e.target.value)}
                placeholder={t("Add pickup point")}
                className="h-9 flex-1"
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddPickupPoint();
                  }
                }}
              />
              <Button type="button" size="sm" variant="outline" onClick={handleAddPickupPoint} className="h-9 px-3">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {formData.pickup_points.length > 0 && (
              <div className="flex flex-wrap gap-1.5 mt-2 max-h-[100px] overflow-y-auto p-1">
                {formData.pickup_points.map((point) => (
                  <Badge key={point} variant="secondary" className="gap-1 text-xs py-0.5">
                    {point}
                    <button
                      type="button"
                      onClick={() => handleRemovePickupPoint(point)}
                      className="ml-1 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground">

              {t("Add all pickup points for this route.")}
            </p>
          </div>

          <DialogFooter className="pt-3 border-t flex-row gap-2 sm:gap-0">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="flex-1 sm:flex-none">

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={loading || !formData.name.trim()} className="flex-1 sm:flex-none">
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {route ? "Update" : "Add"}  {t("Route")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
