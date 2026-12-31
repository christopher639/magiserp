import { useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Pencil, Upload, Trash2, Check } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface SignaturePadProps {
  currentSignatureUrl?: string;
  onSave: (blob: Blob, fileName: string) => Promise<void>;
  onRemove?: () => void;
  title?: string;
  description?: string;
}

export function SignaturePad({
  currentSignatureUrl,
  onSave,
  onRemove,
  title = "Electronic Signature",
  description = "Draw or upload your signature",
}: SignaturePadProps) {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState("draw");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = "#1a3a7a";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const getCoords = (e: React.MouseEvent | React.TouchEvent) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    if ("touches" in e) {
      const touch = e.touches[0];
      return {
        x: (touch.clientX - rect.left) * scaleX,
        y: (touch.clientY - rect.top) * scaleY,
      };
    }
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const startDrawing = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
    setHasDrawn(true);
  };

  const draw = (e: React.MouseEvent | React.TouchEvent) => {
    e.preventDefault();
    if (!isDrawing) return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const stopDrawing = () => setIsDrawing(false);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const saveDrawing = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    try {
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Failed"))), "image/png");
      });
      await onSave(blob, `signature-${Date.now()}.png`);
    } finally {
      setSaving(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) return;
    setSaving(true);
    try {
      await onSave(file, `signature-upload-${Date.now()}.${file.name.split(".").pop()}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Pencil className="h-4 w-4" />
          {title}
        </CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {currentSignatureUrl && (
          <div className="space-y-2">
            <p className="text-sm font-medium text-muted-foreground">{t("Current Signature")}</p>
            <div className="border rounded-lg p-3 bg-white flex items-center justify-between">
              <img
                src={currentSignatureUrl}
                alt={t("Current signature")}
                className="h-16 object-contain"
              />
              {onRemove && (
                <Button variant="ghost" size="icon" onClick={onRemove}>
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              )}
            </div>
          </div>
        )}

        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="w-full">
            <TabsTrigger value="draw" className="flex-1 gap-1">
              <Pencil className="h-3 w-3" />  {t("Draw")}
            </TabsTrigger>
            <TabsTrigger value="upload" className="flex-1 gap-1">
              <Upload className="h-3 w-3" />  {t("Upload")}
            </TabsTrigger>
          </TabsList>
          <TabsContent value="draw" className="space-y-3">
            <div className="border rounded-lg overflow-hidden bg-white touch-none">
              <canvas
                ref={canvasRef}
                width={400}
                height={150}
                className="w-full cursor-crosshair"
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseLeave={stopDrawing}
                onTouchStart={startDrawing}
                onTouchMove={draw}
                onTouchEnd={stopDrawing}
              />
            </div>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={clearCanvas} disabled={!hasDrawn}>
                <Trash2 className="h-3 w-3 mr-1" />  {t("Clear")}
              </Button>
              <Button size="sm" onClick={saveDrawing} disabled={!hasDrawn || saving}>
                <Check className="h-3 w-3 mr-1" /> {saving ? "Saving..." : "Save Signature"}
              </Button>
            </div>
          </TabsContent>
          <TabsContent value="upload" className="space-y-3">
            <div className="border-2 border-dashed rounded-lg p-6 text-center">
              <Upload className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
              <p className="text-sm text-muted-foreground mb-2">

                {t("Upload a PNG or JPG image of your signature")}
              </p>
              <input
                type="file"
                accept="image/png,image/jpeg,image/jpg"
                onChange={handleFileUpload}
                className="hidden"
                id="signature-upload"
                disabled={saving}
              />
              <Button asChild variant="outline" size="sm" disabled={saving}>
                <label htmlFor="signature-upload" className="cursor-pointer">
                  {saving ? "Uploading..." : "Choose File"}
                </label>
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  );
}
