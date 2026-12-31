import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Edit, Save, X, GraduationCap } from "lucide-react";
import { format } from "date-fns";
import { useUIStyles } from "@/hooks/useUIStyles";
import { useLanguage } from "@/contexts/LanguageContext";

interface OutletContext {
  teacher: any;
}

export default function TeacherPortalProfile() {
  const { t: translatePage } = useLanguage();
  const { toast } = useToast();
  const { teacher: initialTeacher } = useOutletContext<OutletContext>();
  const [teacher, setTeacher] = useState<any>(initialTeacher);
  const [loading, setLoading] = useState(!initialTeacher);
  const [isEditing, setIsEditing] = useState(false);
  const { getHeroGradientClass } = useUIStyles();
  const [formData, setFormData] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    specialization: "",
  });

  useEffect(() => {
    if (initialTeacher) {
      setTeacher(initialTeacher);
      setFormData({
        first_name: initialTeacher.first_name || "",
        last_name: initialTeacher.last_name || "",
        email: initialTeacher.email || "",
        phone: initialTeacher.phone || "",
        specialization: initialTeacher.specialization || "",
      });
      setLoading(false);
    }
  }, [initialTeacher]);

  const fetchTeacherData = async () => {
    if (!teacher?.id) return;
    
    try {
      const { data, error } = await azureApi
        .from("teachers")
        .select("*")
        .eq("id", teacher.id)
        .single();

      if (error) throw error;

      setTeacher(data);
      setFormData({
        first_name: data.first_name || "",
        last_name: data.last_name || "",
        email: data.email || "",
        phone: data.phone || "",
        specialization: data.specialization || "",
      });
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to load profile data"),
        variant: "destructive",
      });
    }
  };

  const handleSave = async () => {
    try {
      const { error } = await azureApi
        .from("teachers")
        .update({
          first_name: formData.first_name,
          last_name: formData.last_name,
          email: formData.email,
          phone: formData.phone,
          specialization: formData.specialization,
        })
        .eq("id", teacher.id);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Profile updated successfully"),
      });

      setIsEditing(false);
      fetchTeacherData();
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-2 sm:px-3 md:px-4 py-2 md:py-4 space-y-5">
      <div className={`relative overflow-hidden rounded-2xl ${getHeroGradientClass()} p-4 sm:p-5 md:p-6`}>
        <div className="absolute inset-0 opacity-10">
          <div className="absolute -top-8 -left-8 h-28 w-28 rounded-full bg-white/80" />
          <div className="absolute -bottom-10 right-0 h-36 w-36 rounded-full bg-white/60" />
          <div className="absolute left-1/3 top-1/4 h-16 w-16 rounded-full bg-white/40" />
        </div>

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3 sm:gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-white/15 text-lg font-bold text-white shadow-lg sm:h-20 sm:w-20 sm:text-2xl">
              {teacher?.first_name?.[0] || "T"}{teacher?.last_name?.[0] || "P"}
            </div>

            <div className="text-white">
              <p className="text-[10px] uppercase tracking-[0.2em] text-white/70">{translatePage("Staff Profile")}</p>
              <h1 className="mt-1 text-2xl font-bold leading-tight sm:text-3xl">
                {teacher?.first_name} {teacher?.last_name}
              </h1>
              <p className="mt-1 text-sm text-white/80">
                {teacher?.specialization || "Teacher"}
              </p>
            </div>
          </div>

          <div className="md:self-start">
            {!isEditing ? (
              <Button
                onClick={() => setIsEditing(true)}
                variant="secondary"
                className="bg-white/20 hover:bg-white/30 text-white border-white/30 shadow-sm"
              >
                <Edit className="h-4 w-4 mr-2" />

                {translatePage("Edit Profile")}
              </Button>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={handleSave}
                  variant="secondary"
                  className="bg-white/20 hover:bg-white/30 text-white border-white/30"
                >
                  <Save className="h-4 w-4 mr-2" />

                  {translatePage("Save")}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    setIsEditing(false);
                    fetchTeacherData();
                  }}
                  className="bg-transparent hover:bg-white/10 text-white border-white/30"
                >
                  <X className="h-4 w-4 mr-2" />

                  {translatePage("Cancel")}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1.65fr_1fr]">
        <Card className="border-border/60 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-semibold">{translatePage("Profile Information")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("First Name")}</Label>
                {isEditing ? (
                  <Input
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                  />
                ) : (
                  <p className="text-sm font-medium">{teacher?.first_name || "N/A"}</p>
                )}
              </div>

              <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Last Name")}</Label>
                {isEditing ? (
                  <Input
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                  />
                ) : (
                  <p className="text-sm font-medium">{teacher?.last_name || "N/A"}</p>
                )}
              </div>

              <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Email")}</Label>
                {isEditing ? (
                  <Input
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                ) : (
                  <p className="text-sm font-medium break-all">{teacher?.email || "N/A"}</p>
                )}
              </div>

              <div className="space-y-2 rounded-xl border bg-muted/20 p-3">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Phone")}</Label>
                {isEditing ? (
                  <Input
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                ) : (
                  <p className="text-sm font-medium">{teacher?.phone || "N/A"}</p>
                )}
              </div>

              <div className="space-y-2 rounded-xl border bg-muted/20 p-3 sm:col-span-2">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Specialization")}</Label>
                {isEditing ? (
                  <Input
                    value={formData.specialization}
                    onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                  />
                ) : (
                  <p className="text-sm font-medium">{teacher?.specialization || "N/A"}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border-border/60 shadow-sm">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg font-semibold">{translatePage("Employment Overview")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="rounded-xl border bg-muted/20 p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Employee Number")}</p>
              <p className="mt-1 text-sm font-medium">{teacher?.employee_number || "N/A"}</p>
            </div>

            <div className="rounded-xl border bg-muted/20 p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("TSC Number")}</p>
              <p className="mt-1 text-sm font-medium">{teacher?.tsc_number || "N/A"}</p>
            </div>

            <div className="rounded-xl border bg-muted/20 p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("ID Number")}</p>
              <p className="mt-1 text-sm font-medium">{teacher?.id_number || "N/A"}</p>
            </div>

            <div className="rounded-xl border bg-muted/20 p-3">
              <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Hire Date")}</p>
              <p className="mt-1 text-sm font-medium">
                {teacher?.hired_date
                  ? format(new Date(teacher.hired_date), "MMM dd, yyyy")
                  : "N/A"}
              </p>
            </div>

            {teacher?.department && (
              <div className="rounded-xl border bg-muted/20 p-3">
                <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Department")}</p>
                <p className="mt-1 text-sm font-medium">{teacher.department.name}</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
