import { useState, useEffect } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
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
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, Image, Loader2, Upload, Play, Star } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface GalleryImage {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  category: string;
  display_order: number;
  is_published: boolean;
  created_at: string;
  media_type: "image" | "video";
  video_url: string | null;
  is_hero_featured: boolean;
}

const categories = [
  { value: "facilities", label: "Facilities" },
  { value: "events", label: "Events" },
  { value: "sports", label: "Sports" },
  { value: "academics", label: "Academics" },
  { value: "music", label: "Music / Alma" },
  { value: "general", label: "General" },
];

function extractYouTubeId(url: string): string | null {
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|v\/))([\w-]{11})/);
  return m?.[1] ?? null;
}

export default function Gallery() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const [images, setImages] = useState<GalleryImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedImage, setSelectedImage] = useState<GalleryImage | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [formData, setFormData] = useState({
    title: "",
    description: "",
    image_url: "",
    category: "general",
    display_order: 0,
    is_published: true,
    media_type: "image" as "image" | "video",
    video_url: "",
    is_hero_featured: false,
  });

  useEffect(() => {
    fetchImages();
  }, []);

  const fetchImages = async () => {
    setLoading(true);
    const { data, error } = await azureApi
      .from("gallery_images")
      .select("*")
      .order("display_order", { ascending: true });

    if (error) {
      toast({ title: translatePage("Error"), description: translatePage("Failed to load gallery images"), variant: "destructive" });
    } else {
      setImages((data || []) as unknown as GalleryImage[]);
    }
    setLoading(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const fileExt = file.name.split(".").pop();
    const fileName = `gallery-${Date.now()}.${fileExt}`;

    const { error: uploadError, data } = await azureApi.storage
      .from("avatars")
      .upload(fileName, file);

    if (uploadError) {
      toast({ title: translatePage("Error"), description: translatePage("Failed to upload image"), variant: "destructive" });
      setUploading(false);
      return;
    }

    const { data: { publicUrl } } = azureApi.storage.from("avatars").getPublicUrl(fileName);
    setFormData({ ...formData, image_url: publicUrl });
    setUploading(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const isVideo = formData.media_type === "video";
    if (!formData.title.trim()) {
      toast({ title: translatePage("Error"), description: translatePage("Title is required"), variant: "destructive" });
      return;
    }
    if (isVideo) {
      if (!formData.video_url.trim() || !extractYouTubeId(formData.video_url)) {
        toast({ title: translatePage("Invalid video"), description: translatePage("Please enter a valid YouTube URL"), variant: "destructive" });
        return;
      }
    } else if (!formData.image_url.trim()) {
      toast({ title: translatePage("Error"), description: translatePage("Image is required"), variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      // Enforce only ONE hero-featured video across the table
      if (isVideo && formData.is_hero_featured) {
        await azureApi
          .from("gallery_images")
          .update({ is_hero_featured: false })
          .eq("is_hero_featured", true)
          .neq("id", selectedImage?.id ?? "00000000-0000-0000-0000-000000000000");
      }

      const payload = {
        title: formData.title,
        description: formData.description || null,
        image_url: isVideo ? null : formData.image_url,
        category: formData.category,
        display_order: formData.display_order,
        is_published: formData.is_published,
        media_type: formData.media_type,
        video_url: isVideo ? formData.video_url : null,
        is_hero_featured: isVideo ? formData.is_hero_featured : false,
      };

      if (selectedImage) {
        const { error } = await azureApi
          .from("gallery_images")
          .update(payload)
          .eq("id", selectedImage.id);
        if (error) throw error;
        toast({ title: translatePage("Success"), description: translatePage("Saved successfully") });
      } else {
        const { error } = await azureApi.from("gallery_images").insert(payload as any);
        if (error) throw error;
        toast({ title: translatePage("Success"), description: translatePage("Added successfully") });
      }

      setDialogOpen(false);
      resetForm();
      fetchImages();
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedImage) return;

    try {
      const { error } = await azureApi
        .from("gallery_images")
        .delete()
        .eq("id", selectedImage.id);

      if (error) throw error;
      toast({ title: translatePage("Success"), description: translatePage("Item deleted successfully") });
      setDeleteDialogOpen(false);
      setSelectedImage(null);
      fetchImages();
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    }
  };

  const openEditDialog = (image: GalleryImage) => {
    setSelectedImage(image);
    setFormData({
      title: image.title,
      description: image.description || "",
      image_url: image.image_url || "",
      category: image.category,
      display_order: image.display_order,
      is_published: image.is_published,
      media_type: (image.media_type as "image" | "video") || "image",
      video_url: image.video_url || "",
      is_hero_featured: !!image.is_hero_featured,
    });
    setDialogOpen(true);
  };

  const resetForm = () => {
    setSelectedImage(null);
    setFormData({
      title: "",
      description: "",
      image_url: "",
      category: "general",
      display_order: 0,
      is_published: true,
      media_type: "image",
      video_url: "",
      is_hero_featured: false,
    });
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground">{translatePage("Photo Gallery")}</h1>
            <p className="text-sm text-muted-foreground">{translatePage("Manage images displayed on the public homepage")}</p>
          </div>

          <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) resetForm(); }}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />

                {translatePage("Add Media")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{selectedImage ? "Edit Media" : "Add New Media"}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-2">
                  <button type="button"
                    onClick={() => setFormData({ ...formData, media_type: "image" })}
                    className={`rounded-md border p-2 text-sm font-medium flex items-center justify-center gap-2 ${formData.media_type === "image" ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
                    <Image className="h-4 w-4" />  {translatePage("Image")}
                  </button>
                  <button type="button"
                    onClick={() => setFormData({ ...formData, media_type: "video" })}
                    className={`rounded-md border p-2 text-sm font-medium flex items-center justify-center gap-2 ${formData.media_type === "video" ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
                    <Play className="h-4 w-4" />  {translatePage("YouTube Video")}
                  </button>
                </div>

                <div>
                  <Label>{translatePage("Title *")}</Label>
                  <Input
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder={translatePage("Title")}
                  />
                </div>

                <div>
                  <Label>{translatePage("Description")}</Label>
                  <Textarea
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder={translatePage("Brief description...")}
                    rows={2}
                  />
                </div>

                {formData.media_type === "video" ? (
                  <>
                    <div>
                      <Label>{translatePage("YouTube URL *")}</Label>
                      <Input
                        value={formData.video_url}
                        onChange={(e) => setFormData({ ...formData, video_url: e.target.value })}
                        placeholder={translatePage("https://youtu.be/... or https://www.youtube.com/watch?v=...")}
                      />
                      {formData.video_url && extractYouTubeId(formData.video_url) && (
                        <div className="mt-2 aspect-video w-full rounded-md overflow-hidden bg-black">
                          <iframe
                            className="w-full h-full"
                            src={`https://www.youtube.com/embed/${extractYouTubeId(formData.video_url)}?rel=0&modestbranding=1`}
                            title={translatePage("Preview")}
                            allowFullScreen
                          />
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 rounded-md border border-primary/30 bg-primary/5 p-3">
                      <Switch
                        checked={formData.is_hero_featured}
                        onCheckedChange={(checked) => setFormData({ ...formData, is_hero_featured: checked })}
                      />
                      <div className="flex-1">
                        <Label className="flex items-center gap-1.5"><Star className="h-3.5 w-3.5 text-primary" />  {translatePage("Feature on homepage hero")}</Label>
                        <p className="text-xs text-muted-foreground">{translatePage("Only one video can be featured. Enabling this replaces the current one.")}</p>
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <Label>{translatePage("Image *")}</Label>
                    <div className="space-y-2">
                      <div className="flex gap-2">
                        <Input
                          value={formData.image_url}
                          onChange={(e) => setFormData({ ...formData, image_url: e.target.value })}
                          placeholder={translatePage("Image URL or upload below")}
                          className="flex-1"
                        />
                        <label className="cursor-pointer">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageUpload}
                            className="hidden"
                          />
                          <Button type="button" variant="outline" size="icon" disabled={uploading} asChild>
                            <span>{uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}</span>
                          </Button>
                        </label>
                      </div>
                      {formData.image_url && (
                        <img src={formData.image_url} alt={translatePage("Preview")} className="h-32 w-full object-cover rounded-md" />
                      )}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>{translatePage("Category")}</Label>
                    <Select
                      value={formData.category}
                      onValueChange={(value) => setFormData({ ...formData, category: value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map((cat) => (
                          <SelectItem key={cat.value} value={cat.value}>
                            {cat.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label>{translatePage("Display Order")}</Label>
                    <Input
                      type="number"
                      value={formData.display_order}
                      onChange={(e) => setFormData({ ...formData, display_order: parseInt(e.target.value) || 0 })}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Switch
                    checked={formData.is_published}
                    onCheckedChange={(checked) => setFormData({ ...formData, is_published: checked })}
                  />
                  <Label>{translatePage("Published")}</Label>
                </div>

                <Button type="submit" className="w-full" disabled={saving}>
                  {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                  {selectedImage ? "Update" : "Add"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : images.length === 0 ? (
          <Card>
            <CardContent className="flex flex-col items-center justify-center py-12">
              <Image className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground">{translatePage("No gallery items yet")}</p>
              <p className="text-sm text-muted-foreground">{translatePage("Add photos or YouTube videos to showcase on the homepage")}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {images.map((image) => {
              const isVideo = image.media_type === "video";
              const ytId = isVideo ? extractYouTubeId(image.video_url || "") : null;
              const thumb = ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : image.image_url;
              return (
                <Card key={image.id} className="overflow-hidden group">
                  <div className="relative aspect-square bg-muted">
                    {thumb && (
                      <img src={thumb} alt={image.title} className="w-full h-full object-cover" />
                    )}
                    {isVideo && (
                      <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <div className="h-12 w-12 rounded-full bg-primary/90 text-primary-foreground flex items-center justify-center shadow-lg">
                          <Play className="h-5 w-5 ml-0.5 fill-current" />
                        </div>
                      </div>
                    )}
                    <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2">
                      <Button size="icon" variant="secondary" onClick={() => openEditDialog(image)}>
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="destructive"
                        onClick={() => { setSelectedImage(image); setDeleteDialogOpen(true); }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                    <div className="absolute top-2 left-2 flex flex-col gap-1">
                      {isVideo && (
                        <span className="bg-primary text-primary-foreground text-[10px] font-semibold px-2 py-0.5 rounded">{translatePage("VIDEO")}</span>
                      )}
                      {image.is_hero_featured && (
                        <span className="bg-amber-500 text-white text-[10px] font-semibold px-2 py-0.5 rounded flex items-center gap-1"><Star className="h-2.5 w-2.5" />  {translatePage("HERO")}</span>
                      )}
                    </div>
                    {!image.is_published && (
                      <div className="absolute top-2 right-2 bg-yellow-500 text-white text-xs px-2 py-1 rounded">

                        {translatePage("Draft")}
                      </div>
                    )}
                  </div>
                  <CardContent className="p-3">
                    <p className="font-medium text-sm truncate">{image.title}</p>
                    <p className="text-xs text-muted-foreground capitalize">{image.category}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{translatePage("Delete Image?")}</AlertDialogTitle>
              <AlertDialogDescription>

                {translatePage("This action cannot be undone. This will permanently delete the image from the gallery.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{translatePage("Cancel")}</AlertDialogCancel>
              <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">

                {translatePage("Delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </DashboardLayout>
  );
}