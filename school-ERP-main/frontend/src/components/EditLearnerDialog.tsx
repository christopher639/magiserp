import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useHouses } from "@/hooks/useHouses";
import { useTransportRoutes } from "@/hooks/useTransportRoutes";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { AlertTriangle, Loader2, CheckCircle, Bus, PersonStanding } from "lucide-react";
import { StaffChildVerificationDialog } from "./StaffChildVerificationDialog";
import { LearnerOtherPaymentsSelector } from "@/components/LearnerOtherPaymentsSelector";
import { formatCurrency } from "@/lib/currency";
import { GradeSelect } from "@/components/GradeSelect";
import { useLanguage } from "@/contexts/LanguageContext";

interface EditLearnerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  learner: any;
  onSuccess?: () => void;
}

export function EditLearnerDialog({ open, onOpenChange, learner, onSuccess }: EditLearnerDialogProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [loading, setLoading] = useState(false);
  const [transferring, setTransferring] = useState(false);
  const { grades } = useGrades();
  const { streams } = useStreams();
  const { houses } = useHouses();
  const { routes: transportRoutes } = useTransportRoutes();
  const { currentPeriod } = useAcademicPeriods();
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string>("");
  
  // Staff child verification state
  const [showStaffVerification, setShowStaffVerification] = useState(false);
  const [verifiedStaffInfo, setVerifiedStaffInfo] = useState<{
    name: string;
    employeeNumber: string;
    type: string;
  } | null>(null);
  
  // Transfer state
  const [showTransferSection, setShowTransferSection] = useState(false);
  const [transferData, setTransferData] = useState({
    destination_school: "",
    transfer_date: new Date().toISOString().split("T")[0],
    reason: "",
  });
  
  const [formData, setFormData] = useState({
    admission_number: "",
    first_name: "",
    last_name: "",
    date_of_birth: "",
    gender: "",
    current_grade_id: "",
    current_stream_id: "",
    house_id: "",
    medical_info: "",
    birth_certificate_number: "",
    is_staff_child: false,
    previous_school: "",
    previous_grade: "",
    reason_for_transfer: "",
    allergies: "",
    emergency_contact: "",
    emergency_phone: "",
    assessment_number: "",
    boarding_status: "day_scholar",
    status: "active",
    transport_mode: "walks",
    transport_route_id: "",
    pickup_point: "",
    selectedOtherPaymentIds: [] as string[],
    religion: "",
  });

  const [parentData, setParentData] = useState({
    first_name: "",
    last_name: "",
    phone: "",
    email: "",
    address: "",
  });

  useEffect(() => {
    if (learner && open) {
      setFormData({
        admission_number: learner.admission_number || "",
        first_name: learner.first_name || "",
        last_name: learner.last_name || "",
        date_of_birth: learner.date_of_birth || "",
        gender: learner.gender || "",
        current_grade_id: learner.current_grade_id || "",
        current_stream_id: learner.current_stream_id || "",
        house_id: learner.house_id || "",
        medical_info: learner.medical_info || "",
        birth_certificate_number: learner.birth_certificate_number || "",
        is_staff_child: learner.is_staff_child || false,
        previous_school: learner.previous_school || "",
        previous_grade: learner.previous_grade || "",
        reason_for_transfer: learner.reason_for_transfer || "",
        allergies: learner.allergies || "",
        emergency_contact: learner.emergency_contact || "",
        emergency_phone: learner.emergency_phone || "",
        assessment_number: learner.assessment_number || "",
        boarding_status: learner.boarding_status || "day_scholar",
        status: learner.status || "active",
        transport_mode: learner.transport_mode || "walks",
        transport_route_id: learner.transport_route_id || "",
        pickup_point: learner.pickup_point || "",
        selectedOtherPaymentIds: [],
        religion: learner.religion || "",
      });
      
      // Load existing other payment assignments
      loadLearnerOtherPayments(learner.id);
      
      if (learner.photo_url) {
        setPhotoPreview(learner.photo_url);
      }

      if (learner.parent_id) {
        loadParentData(learner.parent_id);
      }
      
      // Reset transfer state
      setShowTransferSection(false);
      setTransferData({
        destination_school: "",
        transfer_date: new Date().toISOString().split("T")[0],
        reason: "",
      });
      
      // Reset staff verification state
      setVerifiedStaffInfo(null);
    }
  }, [learner, open]);

  const loadParentData = async (parentId: string) => {
    try {
      const { data, error } = await azureApi
        .from("parents")
        .select("*")
        .eq("id", parentId)
        .single();

      if (error) throw error;
      
      if (data) {
        setParentData({
          first_name: data.first_name || "",
          last_name: data.last_name || "",
          phone: data.phone || "",
          email: data.email || "",
          address: data.address || "",
        });
      }
    } catch (error: any) {
      console.error("Error loading parent data:", error);
    }
  };

  const loadLearnerOtherPayments = async (learnerId: string) => {
    if (!currentPeriod?.academic_year) return;
    try {
      const { data, error } = await azureApi
        .from("learner_other_payments")
        .select("category_id")
        .eq("learner_id", learnerId)
        .eq("academic_year", currentPeriod.academic_year);

      if (error) throw error;
      
      if (data) {
        setFormData(prev => ({
          ...prev,
          selectedOtherPaymentIds: data.map(d => d.category_id),
        }));
      }
    } catch (error: any) {
      console.error("Error loading learner other payments:", error);
    }
  };

  const filteredStreams = formData.current_grade_id
    ? streams.filter((stream) => stream.grade_id === formData.current_grade_id)
    : streams;

  // Get selected transport route
  const selectedRoute = transportRoutes.find(r => r.id === formData.transport_route_id);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.first_name || !formData.last_name || !formData.date_of_birth || !formData.gender) {
      toast({
        title: t("Error"),
        description: t("Please fill in all required fields"),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);

      let photoUrl = learner.photo_url;

      if (photoFile) {
        const fileExt = photoFile.name.split('.').pop();
        const fileName = `${learner.id}-${Date.now()}.${fileExt}`;
        const filePath = `learner-photos/${fileName}`;

        const { error: uploadError } = await azureApi.storage
          .from('avatars')
          .upload(filePath, photoFile);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = azureApi.storage
          .from('avatars')
          .getPublicUrl(filePath);

        photoUrl = publicUrl;
      }

      const { error: learnerError } = await azureApi
        .from("learners")
        .update({
          admission_number: formData.admission_number,
          first_name: formData.first_name,
          last_name: formData.last_name,
          date_of_birth: formData.date_of_birth,
          gender: formData.gender as "male" | "female" | "other",
          current_grade_id: formData.current_grade_id || null,
          current_stream_id: formData.current_stream_id || null,
          house_id: formData.house_id || null,
          medical_info: formData.medical_info || null,
          birth_certificate_number: formData.birth_certificate_number || null,
          is_staff_child: formData.is_staff_child,
          previous_school: formData.previous_school || null,
          previous_grade: formData.previous_grade || null,
          reason_for_transfer: formData.reason_for_transfer || null,
          allergies: formData.allergies || null,
          emergency_contact: formData.emergency_contact || null,
          emergency_phone: formData.emergency_phone || null,
          photo_url: photoUrl,
          assessment_number: formData.assessment_number || null,
          boarding_status: formData.boarding_status as "day_scholar" | "boarder",
          status: formData.status,
          transport_mode: formData.transport_mode,
          transport_route_id: formData.transport_route_id || null,
          pickup_point: formData.pickup_point || null,
          has_transport: formData.transport_mode === "bus",
          transport_fee_amount: null, // Transport fees now managed via Other Payments
          religion: formData.religion || null,
        })
        .eq("id", learner.id);

      if (learnerError) throw learnerError;

      // Update other payment assignments
      if (currentPeriod?.academic_year) {
        // First, delete existing assignments for this year
        await azureApi
          .from("learner_other_payments")
          .delete()
          .eq("learner_id", learner.id)
          .eq("academic_year", currentPeriod.academic_year);
        
        // Then insert new assignments
        if (formData.selectedOtherPaymentIds.length > 0) {
          const assignments = formData.selectedOtherPaymentIds.map(categoryId => ({
            learner_id: learner.id,
            category_id: categoryId,
            academic_year: currentPeriod.academic_year,
          }));
          await azureApi.from("learner_other_payments").insert(assignments);
        }
      }

      if (learnerError) throw learnerError;

      if (learner.parent_id && (parentData.first_name || parentData.last_name || parentData.phone)) {
        const { error: parentError } = await azureApi
          .from("parents")
          .update({
            first_name: parentData.first_name,
            last_name: parentData.last_name,
            phone: parentData.phone,
            email: parentData.email || null,
            address: parentData.address || null,
          })
          .eq("id", learner.parent_id);

        if (parentError) throw parentError;
      }

      toast({
        title: t("Success"),
        description: t("Learner information updated successfully"),
      });

      queryClient.invalidateQueries({ queryKey: ["learners"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
      onOpenChange(false);
      if (onSuccess) onSuccess();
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

  const handleTransfer = async () => {
    if (!transferData.destination_school.trim()) {
      toast({
        title: t("Validation Error"),
        description: t("Please enter the destination school"),
        variant: "destructive",
      });
      return;
    }

    try {
      setTransferring(true);

      // Create transfer record
      const { error: transferError } = await azureApi
        .from("transfer_records")
        .insert({
          learner_id: learner.id,
          destination_school: transferData.destination_school,
          reason: transferData.reason || null,
          transfer_date: transferData.transfer_date,
        });

      if (transferError) throw transferError;

      // Update learner status to inactive (transfer record keeps the details)
      const { error: updateError } = await azureApi
        .from("learners")
        .update({ status: "inactive" })
        .eq("id", learner.id);

      if (updateError) throw updateError;

      toast({
        title: t("Success"),
        description: t("Learner has been marked as transferred. They will no longer receive messages."),
      });

      queryClient.invalidateQueries({ queryKey: ["learners"] });
      queryClient.invalidateQueries({ queryKey: ["dashboardStats"] });
      onOpenChange(false);
      if (onSuccess) onSuccess();
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setTransferring(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("Edit Learner Information")}</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-4">
          <Tabs defaultValue="basic" className="w-full">
            <TabsList className="grid w-full grid-cols-5">
              <TabsTrigger value="basic">{t("Basic Info")}</TabsTrigger>
              <TabsTrigger value="parent">{t("Parent Info")}</TabsTrigger>
              <TabsTrigger value="academic">{t("Academic")}</TabsTrigger>
              <TabsTrigger value="medical">{t("Medical")}</TabsTrigger>
              <TabsTrigger value="transfer" className="text-destructive">{t("Transfer")}</TabsTrigger>
            </TabsList>

            <TabsContent value="basic" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label htmlFor="admission_number">{t("Admission Number *")}</Label>
                <Input
                  id="admission_number"
                  value={formData.admission_number}
                  onChange={(e) => setFormData({ ...formData, admission_number: e.target.value })}
                  required
                />
                <p className="text-xs text-muted-foreground">{t("You can manually edit the admission number if needed")}</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="first_name">{t("First Name *")}</Label>
                  <Input
                    id="first_name"
                    value={formData.first_name}
                    onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="last_name">{t("Last Name *")}</Label>
                  <Input
                    id="last_name"
                    value={formData.last_name}
                    onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="date_of_birth">{t("Date of Birth *")}</Label>
                  <Input
                    id="date_of_birth"
                    type="date"
                    value={formData.date_of_birth}
                    onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="gender">{t("Gender *")}</Label>
                  <Select
                    value={formData.gender}
                    onValueChange={(value) => setFormData({ ...formData, gender: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Select gender")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="male">{t("Male")}</SelectItem>
                      <SelectItem value="female">{t("Female")}</SelectItem>
                      <SelectItem value="other">{t("Other")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="current_grade_id">{t("Grade")}</Label>
                  <GradeSelect
                    grades={grades}
                    value={formData.current_grade_id}
                    onValueChange={(value) => setFormData({ ...formData, current_grade_id: value, current_stream_id: "" })}
                    placeholder={t("Select grade")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="current_stream_id">{t("Stream")}</Label>
                  <Select
                    value={formData.current_stream_id}
                    onValueChange={(value) => setFormData({ ...formData, current_stream_id: value })}
                    disabled={!formData.current_grade_id}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Select stream")} />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredStreams.map((stream) => (
                        <SelectItem key={stream.id} value={stream.id}>
                          {stream.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="house_id">{t("House (Optional)")}</Label>
                <Select
                  value={formData.house_id}
                  onValueChange={(value) => setFormData({ ...formData, house_id: value === "none" ? "" : value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder={t("Select house")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">{t("No House")}</SelectItem>
                    {houses.map((house) => (
                      <SelectItem key={house.id} value={house.id}>
                        {house.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="birth_certificate_number">{t("Birth Certificate Number")}</Label>
                  <Input
                    id="birth_certificate_number"
                    value={formData.birth_certificate_number}
                    onChange={(e) => setFormData({ ...formData, birth_certificate_number: e.target.value })}
                    placeholder={t("For official records (not used for login)")}
                  />
                  <p className="text-xs text-muted-foreground">{t("Stored for records only. Learner login uses admission number.")}</p>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="assessment_number">{t("Assessment Number")}</Label>
                  <Input
                    id="assessment_number"
                    value={formData.assessment_number}
                    onChange={(e) => setFormData({ ...formData, assessment_number: e.target.value })}
                    placeholder={t("Enter assessment number")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="boarding_status">{t("Boarding Status *")}</Label>
                  <Select
                    value={formData.boarding_status}
                    onValueChange={(value) => setFormData({ ...formData, boarding_status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Select boarding status")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="day_scholar">{t("Day Scholar")}</SelectItem>
                      <SelectItem value="boarder">{t("Boarder")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="pickup_point">{t("Pickup Point")}</Label>
                  <Input
                    id="pickup_point"
                    value={formData.pickup_point}
                    onChange={(e) => setFormData({ ...formData, pickup_point: e.target.value })}
                    placeholder={t("e.g., Main Gate, Bus Stop A")}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="status">{t("Learner Status")}</Label>
                  <Select
                    value={formData.status}
                    onValueChange={(value) => setFormData({ ...formData, status: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Select status")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">{t("Active")}</SelectItem>
                      <SelectItem value="inactive">{t("Inactive")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">

                    {t("Inactive learners cannot log in, receive messages, or accrue fees.")}
                  </p>
                </div>
              </div>

              {/* Religion field */}
              <div className="space-y-2">
                <Label htmlFor="religion">{t("Religion")}</Label>
                <Input
                  id="religion"
                  value={formData.religion}
                  onChange={(e) => setFormData({ ...formData, religion: e.target.value })}
                  placeholder={t("e.g., Christian, Muslim, Hindu")}
                />
              </div>

              {/* Transport Section */}
              <div className="p-4 bg-muted/50 rounded-lg border space-y-4">
                <div className="flex items-center gap-2">
                  <Bus className="h-4 w-4 text-primary" />
                  <Label className="font-medium text-sm">{t("Transport")}</Label>
                </div>
                
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="transport_mode">{t("How does learner get home? *")}</Label>
                    <Select 
                      value={formData.transport_mode} 
                      onValueChange={(value) => {
                        setFormData({ 
                          ...formData, 
                          transport_mode: value,
                          transport_route_id: value === "walks" ? "" : formData.transport_route_id,
                          pickup_point: value === "walks" ? "" : formData.pickup_point,
                        });
                      }}
                    >
                      <SelectTrigger id="transport_mode">
                        <SelectValue placeholder={t("Select transport mode")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="walks">
                          <div className="flex items-center gap-2">
                            <PersonStanding className="h-4 w-4" />

                            {t("Walks Home / Parent Picks Up")}
                          </div>
                        </SelectItem>
                        <SelectItem value="bus">
                          <div className="flex items-center gap-2">
                            <Bus className="h-4 w-4" />

                            {t("School Bus")}
                          </div>
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  {formData.transport_mode === "bus" && (
                    <>
                      <div className="space-y-2">
                        <Label htmlFor="transport_route">{t("Route *")}</Label>
                        <Select 
                          value={formData.transport_route_id} 
                          onValueChange={(value) => setFormData({ 
                            ...formData, 
                            transport_route_id: value,
                            pickup_point: ""
                          })}
                        >
                          <SelectTrigger id="transport_route">
                            <SelectValue placeholder={t("Select route")} />
                          </SelectTrigger>
                          <SelectContent>
                            {transportRoutes.map((route) => (
                              <SelectItem key={route.id} value={route.id}>
                                {route.name} - {formatCurrency(route.fee_amount)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {transportRoutes.length === 0 && (
                          <p className="text-xs text-muted-foreground">{t("No routes configured. Add routes in Finance → Routes.")}</p>
                        )}
                      </div>

                      {selectedRoute && selectedRoute.pickup_points.length > 0 && (
                        <div className="space-y-2">
                          <Label htmlFor="pickup_point">{t("Pickup Point *")}</Label>
                          <Select 
                            value={formData.pickup_point} 
                            onValueChange={(value) => setFormData({ ...formData, pickup_point: value })}
                          >
                            <SelectTrigger id="pickup_point">
                              <SelectValue placeholder={t("Select pickup point")} />
                            </SelectTrigger>
                            <SelectContent>
                              {selectedRoute.pickup_points.map((point) => (
                                <SelectItem key={point} value={point}>
                                  {point}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}

                      {selectedRoute && selectedRoute.pickup_points.length === 0 && (
                        <div className="space-y-2">
                          <Label htmlFor="pickup_point_manual">{t("Pickup Point")}</Label>
                          <Input
                            id="pickup_point_manual"
                            value={formData.pickup_point}
                            onChange={(e) => setFormData({ ...formData, pickup_point: e.target.value })}
                            placeholder={t("Enter pickup point")}
                          />
                        </div>
                      )}

                    </>
                  )}
                </div>
              </div>

              {/* Additional Fees Section */}
              <LearnerOtherPaymentsSelector
                selectedCategoryIds={formData.selectedOtherPaymentIds}
                onSelectionChange={(ids) => setFormData({ ...formData, selectedOtherPaymentIds: ids })}
                showTransportReminder={formData.transport_mode === "bus"}
                gradeId={formData.current_grade_id}
              />


              <div className="space-y-2">
                <Label>{t("Learner Photo")}</Label>
                <div className="flex items-center gap-4">
                  {photoPreview && (
                    <img src={photoPreview} alt={t("Preview")} className="h-24 w-24 rounded-full object-cover" />
                  )}
                  <div>
                    <Input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="cursor-pointer"
                    />
                    <p className="text-xs text-muted-foreground mt-1">{t("Upload a photo (optional)")}</p>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="academic" className="space-y-4 mt-4">
              <h3 className="font-medium mb-4">{t("Previous School Information")}</h3>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="previous_school">{t("Previous School")}</Label>
                  <Input
                    id="previous_school"
                    value={formData.previous_school}
                    onChange={(e) => setFormData({ ...formData, previous_school: e.target.value })}
                    placeholder={t("Enter previous school name")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="previous_grade">{t("Previous Grade")}</Label>
                  <Input
                    id="previous_grade"
                    value={formData.previous_grade}
                    onChange={(e) => setFormData({ ...formData, previous_grade: e.target.value })}
                    placeholder={t("Enter previous grade")}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="reason_for_transfer">{t("Reason for Transfer")}</Label>
                <Textarea
                  id="reason_for_transfer"
                  value={formData.reason_for_transfer}
                  onChange={(e) => setFormData({ ...formData, reason_for_transfer: e.target.value })}
                  placeholder={t("Enter reason for transferring schools")}
                  rows={3}
                />
              </div>
            </TabsContent>

            <TabsContent value="parent" className="space-y-4 mt-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("Parent First Name")}</Label>
                  <Input
                    value={parentData.first_name}
                    onChange={(e) => setParentData({ ...parentData, first_name: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("Parent Last Name")}</Label>
                  <Input
                    value={parentData.last_name}
                    onChange={(e) => setParentData({ ...parentData, last_name: e.target.value })}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("Phone")}</Label>
                  <Input
                    value={parentData.phone}
                    onChange={(e) => setParentData({ ...parentData, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("Email (Optional)")}</Label>
                  <Input
                    type="text"
                    value={parentData.email}
                    onChange={(e) => setParentData({ ...parentData, email: e.target.value })}
                    placeholder={t("Optional - leave empty if not available")}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("Address")}</Label>
                <Textarea
                  value={parentData.address}
                  onChange={(e) => setParentData({ ...parentData, address: e.target.value })}
                  rows={3}
                />
              </div>
            </TabsContent>

            <TabsContent value="medical" className="space-y-4 mt-4">
              <div className="space-y-2">
                <Label>{t("Medical Information")}</Label>
                <Textarea
                  value={formData.medical_info}
                  onChange={(e) => setFormData({ ...formData, medical_info: e.target.value })}
                  placeholder={t("Any medical conditions...")}
                  rows={3}
                />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="allergies">{t("Allergies")}</Label>
                  <Input
                    id="allergies"
                    value={formData.allergies}
                    onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
                    placeholder={t("Any known allergies")}
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="emergency_contact">{t("Emergency Contact Name")}</Label>
                  <Input
                    id="emergency_contact"
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                    placeholder={t("Emergency contact person")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="emergency_phone">{t("Emergency Contact Phone")}</Label>
                  <Input
                    id="emergency_phone"
                    value={formData.emergency_phone}
                    onChange={(e) => setFormData({ ...formData, emergency_phone: e.target.value })}
                    placeholder={t("Emergency phone number")}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label>{t("Allergies")}</Label>
                <Textarea
                  value={formData.allergies}
                  onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
                  placeholder={t("List any allergies...")}
                  rows={2}
                />
              </div>


              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label>{t("Emergency Contact Name")}</Label>
                  <Input
                    value={formData.emergency_contact}
                    onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label>{t("Emergency Contact Phone")}</Label>
                  <Input
                    value={formData.emergency_phone}
                    onChange={(e) => setFormData({ ...formData, emergency_phone: e.target.value })}
                  />
                </div>
              </div>
            </TabsContent>

            {/* Transfer Tab */}
            <TabsContent value="transfer" className="space-y-4 mt-4">
              <div className="p-4 bg-destructive/10 border border-destructive/20 rounded-lg">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="h-5 w-5 text-destructive mt-0.5" />
                  <div>
                    <h4 className="font-medium text-destructive">{t("Transfer Learner to Another School")}</h4>
                    <p className="text-sm text-muted-foreground mt-1">

                      {t("This action will mark the learner as transferred. They will be removed from active learners \n                      and their parent will no longer receive messages from the system.")}
                    </p>
                  </div>
                </div>
              </div>

              {learner?.status === "inactive" ? (
                <div className="p-4 bg-muted rounded-lg text-center">
                  <p className="text-muted-foreground">{t("This learner is already inactive.")}</p>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="destination_school">{t("Destination School *")}</Label>
                    <Input
                      id="destination_school"
                      value={transferData.destination_school}
                      onChange={(e) => setTransferData({ ...transferData, destination_school: e.target.value })}
                      placeholder={t("Enter the name of the school")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="transfer_date">{t("Transfer Date")}</Label>
                    <Input
                      id="transfer_date"
                      type="date"
                      value={transferData.transfer_date}
                      onChange={(e) => setTransferData({ ...transferData, transfer_date: e.target.value })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="transfer_reason">{t("Reason for Transfer (Optional)")}</Label>
                    <Textarea
                      id="transfer_reason"
                      value={transferData.reason}
                      onChange={(e) => setTransferData({ ...transferData, reason: e.target.value })}
                      placeholder={t("Enter reason for transfer")}
                      rows={3}
                    />
                  </div>

                  <Button
                    type="button"
                    variant="destructive"
                    onClick={handleTransfer}
                    disabled={transferring || !transferData.destination_school.trim()}
                    className="w-full"
                  >
                    {transferring && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {transferring ? "Processing Transfer..." : "Transfer Learner"}
                  </Button>
                </>
              )}
            </TabsContent>
          </Tabs>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
        
        {/* Staff Child Verification Dialog */}
        <StaffChildVerificationDialog
          open={showStaffVerification}
          onOpenChange={setShowStaffVerification}
          onVerified={(staffInfo) => {
            setFormData({ ...formData, is_staff_child: true });
            setVerifiedStaffInfo(staffInfo);
          }}
          onCancel={() => {
            // Don't change the checkbox state if cancelled
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
