import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { User, Users as UsersIcon, FileText, Heart, Loader2, Search, Download, Bus, PersonStanding, X } from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useLearners } from "@/hooks/useLearners";
import { useHouses } from "@/hooks/useHouses";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useTransportRoutes } from "@/hooks/useTransportRoutes";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { learnerSchema, LEARNER_ACADEMIC_STAGES } from "@/lib/validations/learner";
import { useVisitorAccess } from "@/hooks/useVisitorAccess";
import { useAcademicPeriods } from "@/hooks/useAcademicPeriods";
import { LearnerOtherPaymentsSelector } from "@/components/LearnerOtherPaymentsSelector";
import { formatCurrency } from "@/lib/currency";
import { GradeSelect } from "@/components/GradeSelect";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

// Avatar color utilities for learners
const avatarColors = [
  "bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", 
  "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-teal-500",
  "bg-orange-500", "bg-cyan-500", "bg-rose-500", "bg-emerald-500"
];

const getAvatarColor = (firstName: string, lastName: string) => {
  const combined = `${firstName}${lastName}`;
  const index = combined.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % avatarColors.length;
  return avatarColors[index];
};

const getInitials = (firstName: string, lastName: string) => {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
};

interface FormData {
  // Basic Info
  firstName: string;
  lastName: string;
  admissionNumber: string;
  dateOfBirth: string;
  gender: string;
  photoFile: File | null;
  birthCertificateNumber: string;
  religion: string;
  isStaffChild: boolean;
  staffEmployeeNumber: string;
  boardingStatus: string;
  houseId: string;
  assessmentNumber: string;
  transportMode: string;
  transportRouteId: string;
  pickupPoint: string;
  selectedOtherPaymentIds: string[];
  
  // Parent Info
  parentFirstName: string;
  parentLastName: string;
  parentPhone: string;
  parentEmail: string;
  parentOccupation: string;
  parentAddress: string;
  parentRelationship: string;
  
  // Academic Info
  academicStage: string;
  gradeId: string;
  streamId: string;
  enrollmentDate: string;
  previousSchool: string;
  previousGrade: string;
  reasonForTransfer: string;
  
  // Medical Info
  medicalInfo: string;
  allergies: string;
  emergencyContact: string;
  emergencyPhone: string;
}

const FORM_STORAGE_KEY = "learner_form_draft";

export default function AddLearnerPage() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const autoImportedRef = useRef(false);
  const [currentTab, setCurrentTab] = useState("basicA");
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [applicationNumber, setApplicationNumber] = useState("");
  const [importingApplication, setImportingApplication] = useState(false);
  const [formData, setFormData] = useState<FormData>({
    firstName: "",
    lastName: "",
    admissionNumber: "",
    dateOfBirth: "",
    gender: "",
    photoFile: null,
    birthCertificateNumber: "",
    religion: "",
    isStaffChild: false,
    staffEmployeeNumber: "",
    boardingStatus: "day_scholar",
    houseId: "",
    assessmentNumber: "",
    transportMode: "walks",
    transportRouteId: "",
    pickupPoint: "",
    selectedOtherPaymentIds: [],
    parentFirstName: "",
    parentLastName: "",
    parentPhone: "",
    parentEmail: "",
    parentOccupation: "",
    parentAddress: "",
    parentRelationship: "",
    academicStage: "",
    gradeId: "",
    streamId: "",
    enrollmentDate: new Date().toISOString().split('T')[0],
    previousSchool: "",
    previousGrade: "",
    reasonForTransfer: "",
    medicalInfo: "",
    allergies: "",
    emergencyContact: "",
    emergencyPhone: "",
  });

  const { grades, loading: gradesLoading } = useGrades();
  const { streams, loading: streamsLoading } = useStreams();
  const { houses } = useHouses();
  const { routes: transportRoutes } = useTransportRoutes();
  const { addLearner, fetchLearners } = useLearners();
  const { schoolInfo } = useSchoolInfo();
  const { toast } = useToast();
  const { checkAccess } = useVisitorAccess();
  const { currentPeriod } = useAcademicPeriods();

  // Get selected route for pickup points
  const selectedRoute = transportRoutes.find(r => r.id === formData.transportRouteId);

  // Filter streams based on selected grade
  const filteredStreams = formData.gradeId
    ? streams.filter((stream) => stream.grade_id === formData.gradeId)
    : [];

  // Load saved form data on mount
  useEffect(() => {
    const savedData = localStorage.getItem(FORM_STORAGE_KEY);
    if (savedData) {
      try {
        const parsed = JSON.parse(savedData);
        setFormData({
          ...parsed,
          admissionNumber: parsed.admissionNumber || "",
          academicStage: parsed.academicStage || "",
          photoFile: null,
        });
        if (parsed.photoPreview) {
          setImagePreview(parsed.photoPreview);
        }
      } catch (e) {
        console.error("Failed to load saved form data", e);
      }
    }
  }, []);

  // Auto-save form data
  useEffect(() => {
    const dataToSave = {
      ...formData,
      photoFile: null,
      photoPreview: imagePreview,
    };
    localStorage.setItem(FORM_STORAGE_KEY, JSON.stringify(dataToSave));
  }, [formData, imagePreview]);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      if (!file.type.startsWith("image/")) {
        toast({
          title: translatePage("Invalid file"),
          description: translatePage("Please upload an image file (PNG, JPG, JPEG)"),
          variant: "destructive",
        });
        return;
      }

      setFormData({ ...formData, photoFile: file });
      const reader = new FileReader();
      reader.onloadend = () => {
        setImagePreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleCancel = () => {
    setFormData({
      firstName: "",
      lastName: "",
      admissionNumber: "",
      dateOfBirth: "",
      gender: "",
      photoFile: null,
      birthCertificateNumber: "",
      religion: "",
      isStaffChild: false,
      staffEmployeeNumber: "",
      boardingStatus: "day_scholar",
      houseId: "",
      assessmentNumber: "",
      transportMode: "walks",
      transportRouteId: "",
      pickupPoint: "",
      selectedOtherPaymentIds: [],
      parentFirstName: "",
      parentLastName: "",
      parentPhone: "",
      parentEmail: "",
      parentOccupation: "",
      parentAddress: "",
      parentRelationship: "",
      academicStage: "",
      gradeId: "",
      streamId: "",
      enrollmentDate: new Date().toISOString().split('T')[0],
      previousSchool: "",
      previousGrade: "",
      reasonForTransfer: "",
      medicalInfo: "",
      allergies: "",
      emergencyContact: "",
      emergencyPhone: "",
    });
    setImagePreview(null);
    setCurrentTab("basicA");
    setApplicationNumber("");
    localStorage.removeItem(FORM_STORAGE_KEY);
    if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate("/learners", { replace: true });
    }
  };

  // Import from application
  const handleImportFromApplication = async (applicationNo?: string) => {
    const appNo = (applicationNo ?? applicationNumber).trim();
    if (!appNo) {
      toast({
        title: translatePage("Application number required"),
        description: translatePage("Please enter an application number to import"),
        variant: "destructive",
      });
      return;
    }

    setImportingApplication(true);
    try {
      const { data: application, error } = await azureApi
        .from("applications")
        .select("*")
        .eq("application_number", appNo)
        .eq("status", "approved")
        .single();

      if (error || !application) {
        toast({
          title: translatePage("Application not found"),
          description: translatePage("No approved application found with this number. Make sure the application has been approved."),
          variant: "destructive",
        });
        return;
      }

      // Auto-fill form with application data
      setFormData(prev => ({
        ...prev,
        firstName: application.first_name,
        lastName: application.last_name,
        dateOfBirth: application.date_of_birth,
        gender: application.gender,
        birthCertificateNumber: application.birth_certificate_number || "",
        religion: application.religion || "",
        boardingStatus: application.boarding_status === "boarding" ? "boarder" : "day_scholar",
        parentFirstName: application.parent_first_name,
        parentLastName: application.parent_last_name,
        parentPhone: application.parent_phone,
        parentEmail: application.parent_email,
        parentAddress: application.parent_address || "",
        parentRelationship: application.parent_relationship || "",
        gradeId: application.applying_for_grade_id || "",
        previousSchool: application.previous_school || "",
        previousGrade: application.previous_grade || "",
        medicalInfo: application.medical_info || "",
        allergies: application.allergies || "",
        emergencyContact: application.emergency_contact || "",
        emergencyPhone: application.emergency_phone || "",
      }));

      toast({
        title: translatePage("Application imported"),
        description: `Imported data for ${application.first_name} ${application.last_name}. Please complete the remaining fields.`,
      });
    } catch (error: any) {
      toast({
        title: translatePage("Import failed"),
        description: error.message || "Failed to import application data",
        variant: "destructive",
      });
    } finally {
      setImportingApplication(false);
    }
  };

  useEffect(() => {
    const param = searchParams.get("application") || searchParams.get("applicationNumber");
    if (param && !autoImportedRef.current) {
      autoImportedRef.current = true;
      setApplicationNumber(param);
      handleImportFromApplication(param);
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!checkAccess("add learners")) return;
    // Validate staff employee number if staff child is checked
    if (formData.isStaffChild) {
      if (!formData.staffEmployeeNumber.trim()) {
        toast({
          title: translatePage("Validation Error"),
          description: translatePage("Please provide staff employee number"),
          variant: "destructive",
        });
        setCurrentTab("basicB");
        return;
      }

      // Check if employee number exists in teachers or non_teaching_staff
      const { data: teacher } = await azureApi
        .from("teachers")
        .select("id")
        .eq("employee_number", formData.staffEmployeeNumber)
        .maybeSingle();

      const { data: nonTeachingStaff } = await azureApi
        .from("non_teaching_staff")
        .select("id")
        .eq("employee_number", formData.staffEmployeeNumber)
        .maybeSingle();

      if (!teacher && !nonTeachingStaff) {
        toast({
          title: translatePage("Invalid Employee Number"),
          description: translatePage("The provided employee number does not exist in our staff records"),
          variant: "destructive",
        });
        setCurrentTab("basicB");
        return;
      }
    }

    // Validate house requirement for boarders
    if (formData.boardingStatus === "boarder" && !formData.houseId) {
      toast({
        title: translatePage("Validation Error"),
        description: translatePage("Boarders must be assigned to a house"),
        variant: "destructive",
      });
      setCurrentTab("basicB");
      return;
    }
    
    // Validate form data using Zod schema
    const validationResult = learnerSchema.safeParse(formData);
    
    if (!validationResult.success) {
      const firstError = validationResult.error.errors[0];
      toast({
        title: translatePage("Validation Error"),
        description: firstError.message,
        variant: "destructive",
      });
      
      // Navigate to the appropriate tab based on the error field
      if (firstError.path[0]?.toString().includes('parent')) {
        setCurrentTab("parents");
      } else if (['gradeId', 'streamId', 'enrollmentDate'].includes(firstError.path[0]?.toString())) {
        setCurrentTab("academic");
      } else if (['previousSchool', 'previousGrade', 'reasonForTransfer'].includes(firstError.path[0]?.toString())) {
        setCurrentTab("previous");
      } else if (['medicalInfo', 'allergies', 'emergencyContact', 'emergencyPhone'].includes(firstError.path[0]?.toString())) {
        setCurrentTab("medical");
      } else if (["firstName", "lastName", "dateOfBirth", "gender", "academicStage"].includes(firstError.path[0]?.toString())) {
        setCurrentTab("basicA");
      } else {
        setCurrentTab("basicB");
      }
      return;
    }

    setSubmitting(true);

    try {
      // Upload photo if provided
      let photoUrl = null;
      if (formData.photoFile) {
        const fileExt = formData.photoFile.name.split(".").pop();
        const fileName = `${Date.now()}.${fileExt}`;
        const filePath = `learner-photos/${fileName}`;

        const { error: uploadError } = await azureApi.storage
          .from("avatars")
          .upload(filePath, formData.photoFile);

        if (uploadError) throw uploadError;

        const { data: { publicUrl } } = azureApi.storage
          .from("avatars")
          .getPublicUrl(filePath);
        
        photoUrl = publicUrl;
      }

      // Create or find parent
      let parentId = null;
      if (formData.parentPhone) {
        const { data: existingParent } = await azureApi
          .from("parents")
          .select("id")
          .eq("phone", formData.parentPhone)
          .maybeSingle();

        if (existingParent) {
          parentId = existingParent.id;
        } else {
          const { data: newParent, error: parentError } = await azureApi
            .from("parents")
            .insert({
              first_name: formData.parentFirstName,
              last_name: formData.parentLastName,
              phone: formData.parentPhone,
              email: formData.parentEmail || null,
              address: formData.parentAddress || null,
              relationship: formData.parentRelationship || null,
            })
            .select()
            .single();

          if (parentError) throw parentError;
          parentId = newParent.id;
        }
      }

      // Add learner (admission number auto-generated)
      await addLearner({
        first_name: formData.firstName,
        last_name: formData.lastName,
        ...(formData.admissionNumber.trim() ? { admission_number: formData.admissionNumber.trim() } : {}),
        date_of_birth: formData.dateOfBirth,
        gender: formData.gender,
        current_grade_id: formData.gradeId,
        current_stream_id: formData.streamId,
        academic_stage: formData.academicStage,
        photo_url: photoUrl,
        parent_id: parentId,
        enrollment_date: formData.enrollmentDate,
        birth_certificate_number: formData.birthCertificateNumber || null,
        religion: formData.religion || null,
        is_staff_child: formData.isStaffChild,
        boarding_status: formData.boardingStatus,
        status: "active",
        house_id: formData.houseId || null,
        assessment_number: formData.assessmentNumber || null,
        previous_school: formData.previousSchool || null,
        previous_grade: formData.previousGrade || null,
        reason_for_transfer: formData.reasonForTransfer || null,
        allergies: formData.allergies || null,
        emergency_contact: formData.emergencyContact || null,
        emergency_phone: formData.emergencyPhone || null,
        medical_info: formData.medicalInfo || null,
        pickup_point: formData.pickupPoint || null,
        transport_mode: formData.transportMode,
        transport_route_id: formData.transportRouteId || null,
        has_transport: formData.transportMode === "bus",
        transport_fee_amount: null, // Transport fees now managed via Other Payments
      });

      // Get the newly created learner for assigning other payments
      const { data: newLearnerData } = await azureApi
        .from("learners")
        .select("id, admission_number")
        .eq("first_name", formData.firstName)
        .eq("last_name", formData.lastName)
        .eq("date_of_birth", formData.dateOfBirth)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      // Assign selected other payment categories
      if (newLearnerData && formData.selectedOtherPaymentIds.length > 0 && currentPeriod?.academic_year) {
        const assignments = formData.selectedOtherPaymentIds.map(categoryId => ({
          learner_id: newLearnerData.id,
          category_id: categoryId,
          academic_year: currentPeriod.academic_year,
        }));
        await azureApi.from("learner_other_payments").insert(assignments);
      }

      // Get the newly created learner's admission number
      const { data: newLearner } = await azureApi
        .from("learners")
        .select("admission_number")
        .eq("first_name", formData.firstName)
        .eq("last_name", formData.lastName)
        .eq("date_of_birth", formData.dateOfBirth)
        .order("created_at", { ascending: false })
        .limit(1)
        .single();

      // Send credentials via SMS and Email to parent
      if (newLearner && (formData.parentPhone || formData.parentEmail)) {
        try {
          await azureApi.functions.invoke("send-credentials-sms", {
            body: {
              type: "learner",
              phone: formData.parentPhone || null,
              email: formData.parentEmail || null,
              credentials: {
                learnerName: `${formData.firstName} ${formData.lastName}`,
                admissionNumber: newLearner.admission_number,
                birthCertificate: formData.birthCertificateNumber,
                portalUrl: window.location.origin + "/auth"
              },
              schoolName: schoolInfo?.school_name || "School"
            }
          });
        } catch (smsError) {
          console.log("Credentials sending failed:", smsError);
        }
      }

      handleCancel();
      await fetchLearners();

      toast({
        title: translatePage("Success"),
        description: translatePage("Learner added successfully with auto-generated admission number. Credentials sent via SMS."),
      });
    } catch (error: any) {
      console.error("Error adding learner:", error);
      
      let errorTitle = "Error Adding Learner";
      let errorDescription = "An unexpected error occurred";
      
      // Parse specific error messages
      if (error.message) {
        if (error.message.includes("parents") && error.message.includes("row-level security")) {
          errorTitle = "Permission Error";
          errorDescription = "Unable to create parent record. You must be logged in as an admin to add learners. Please check your login credentials.";
        } else if (error.message.includes("learners") && error.message.includes("row-level security")) {
          errorTitle = "Permission Error";
          errorDescription = "Unable to create learner record. You must be logged in as an admin to add learners. Please check your login credentials.";
        } else if (error.message.includes("user_roles") && error.message.includes("row-level security")) {
          errorTitle = "Permission Error";
          errorDescription = "Unable to create user roles. You must be logged in as an admin to add learners. Please check your login credentials.";
        } else if (error.message.includes("duplicate key")) {
          errorTitle = "Duplicate Entry";
          errorDescription = "A record with this information already exists. Please check the admission number, birth certificate number, or parent phone number.";
        } else if (error.message.includes("foreign key")) {
          errorTitle = "Invalid Reference";
          errorDescription = "The selected grade or stream does not exist. Please refresh the page and try again.";
        } else if (error.message.includes("not null")) {
          errorTitle = "Missing Required Field";
          errorDescription = "A required field is missing. Please ensure all mandatory fields are filled.";
        } else {
          // Use the original error message if it doesn't match our specific cases
          errorDescription = error.message;
        }
      }
      
      toast({
        title: errorTitle,
        description: errorDescription,
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <div className="mx-auto w-full max-w-5xl space-y-4 pb-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-foreground">{translatePage("Add New Learner")}</h1>
          <p className="text-sm text-muted-foreground">

            {translatePage("Complete each section to register a new learner.")}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="hidden md:flex items-center gap-2">
            <div className="relative w-[300px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={translatePage("Application number")}
                value={applicationNumber}
                onChange={(e) => setApplicationNumber(e.target.value)}
                className="pl-9 h-9"
              />
            </div>
            <Button
              type="button"
              variant="secondary"
              className="h-9"
              onClick={() => handleImportFromApplication()}
              disabled={importingApplication}
            >
              {importingApplication ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                  {translatePage("Importing...")}
                </>
              ) : (
                <>
                  <Download className="mr-2 h-4 w-4" />

                  {translatePage("Import Learner")}
                </>
              )}
            </Button>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="h-9 w-9"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate("/learners", { replace: true });
              }
            }}
            aria-label={translatePage("Close")}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>
      </div>

      {/* Compact mobile import */}
      <div className="md:hidden p-3 bg-muted/40 rounded-lg border border-dashed">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={translatePage("Application number")}
              value={applicationNumber}
              onChange={(e) => setApplicationNumber(e.target.value)}
              className="pl-9 h-9"
            />
          </div>
          <Button
            type="button"
            variant="secondary"
            className="h-9"
            onClick={() => handleImportFromApplication()}
            disabled={importingApplication}
          >
            {importingApplication ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      <form onSubmit={handleSubmit}>
          <Tabs value={currentTab} onValueChange={setCurrentTab} className="flex w-full flex-col">
            <TabsList className="order-last mt-4 grid w-full grid-cols-2 gap-2 h-auto bg-transparent p-0 sm:order-first sm:mt-0 sm:grid-cols-4 lg:grid-cols-7">
              <TabsTrigger
                value="basicA"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <User className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Basic A")}
              </TabsTrigger>
              <TabsTrigger
                value="basicB"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <User className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Basic B")}
              </TabsTrigger>
              <TabsTrigger
                value="transport"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <Bus className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Transport")}
              </TabsTrigger>
              <TabsTrigger
                value="parents"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <UsersIcon className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Parents")}
              </TabsTrigger>
              <TabsTrigger
                value="academic"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Academic")}
              </TabsTrigger>
              <TabsTrigger
                value="previous"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <FileText className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Previous")}
              </TabsTrigger>
              <TabsTrigger
                value="medical"
                className={cn(
                  "h-11 rounded-lg border border-border bg-card text-xs font-medium text-muted-foreground shadow-sm transition-all",
                  "hover:bg-muted/50 hover:text-foreground",
                  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:border-primary/60 data-[state=active]:shadow"
                )}
              >
                <Heart className="mr-1.5 h-3.5 w-3.5" />

                {translatePage("Medical")}
              </TabsTrigger>
            </TabsList>

            {/* Basic Information A */}
            <TabsContent value="basicA" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <User className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Learner Information - Basic A")}</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-[auto,1fr] items-center mb-2">
                    <div className="relative justify-self-center md:justify-self-start">
                      {imagePreview ? (
                        <img src={imagePreview} alt={translatePage("Learner")} className="h-20 w-20 rounded-full object-cover border-2 border-border" />
                      ) : formData.firstName && formData.lastName ? (
                        <div className={`h-20 w-20 rounded-full flex items-center justify-center border-2 border-border text-white text-xl font-bold ${getAvatarColor(formData.firstName, formData.lastName)}`}>
                          {getInitials(formData.firstName, formData.lastName)}
                        </div>
                      ) : (
                        <div className="h-20 w-20 rounded-full bg-muted flex items-center justify-center border-2 border-border">
                          <User className="h-10 w-10 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="photo">{translatePage("Learner Photo (Optional)")}</Label>
                      <Input 
                        id="photo" 
                        type="file" 
                        accept="image/png,image/jpeg,image/jpg" 
                        onChange={handleImageChange}
                        className="cursor-pointer h-9"
                      />
                      <p className="text-xs text-muted-foreground">{translatePage("PNG/JPG. If none uploaded, initials are used.")}</p>
                    </div>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="firstName">{translatePage("First Name *")}</Label>
                      <Input
                        id="firstName"
                        placeholder={translatePage("Enter first name")}
                        value={formData.firstName}
                        onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="lastName">{translatePage("Last Name *")}</Label>
                      <Input
                        id="lastName"
                        placeholder={translatePage("Enter last name")}
                        value={formData.lastName}
                        onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="admissionNumber">{translatePage("Admission Number (Optional)")}</Label>
                      <Input
                        id="admissionNumber"
                        placeholder={translatePage("Leave blank to generate automatically")}
                        value={formData.admissionNumber}
                        onChange={(e) => setFormData({ ...formData, admissionNumber: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="academicStage">{translatePage("Academic Stage *")}</Label>
                      <Select
                        value={formData.academicStage}
                        onValueChange={(value) => setFormData({ ...formData, academicStage: value })}
                        required
                      >
                        <SelectTrigger id="academicStage">
                          <SelectValue placeholder={translatePage("Select academic stage")} />
                        </SelectTrigger>
                        <SelectContent>
                          {LEARNER_ACADEMIC_STAGES.map((stage) => (
                            <SelectItem key={stage} value={stage}>{stage}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="dateOfBirth">{translatePage("Date of Birth *")}</Label>
                      <Input
                        id="dateOfBirth"
                        type="date"
                        value={formData.dateOfBirth}
                        onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="gender">{translatePage("Gender *")}</Label>
                      <Select value={formData.gender} onValueChange={(value) => setFormData({ ...formData, gender: value })} required>
                        <SelectTrigger id="gender">
                          <SelectValue placeholder={translatePage("Select gender")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="male">{translatePage("Male")}</SelectItem>
                          <SelectItem value="female">{translatePage("Female")}</SelectItem>
                          <SelectItem value="other">{translatePage("Other")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  
                </CardContent>
              </Card>

              <div className="flex justify-end">
                <Button type="button" onClick={() => setCurrentTab("basicB")}>{translatePage("Next: Basic B")}</Button>
              </div>
            </TabsContent>

            {/* Basic Information B */}
            <TabsContent value="basicB" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <User className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Learner Information - Basic B")}</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="birthCertificateNumber">{translatePage("Birth Certificate Number (Optional)")}</Label>
                      <Input
                        id="birthCertificateNumber"
                        placeholder={translatePage("Enter birth certificate number")}
                        value={formData.birthCertificateNumber}
                        onChange={(e) => setFormData({ ...formData, birthCertificateNumber: e.target.value })}
                      />
                      <p className="text-xs text-muted-foreground">{translatePage("For official records only. Portal login uses admission number.")}</p>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="religion">{translatePage("Religion")}</Label>
                      <Input
                        id="religion"
                        placeholder={translatePage("e.g., Christian, Muslim, Hindu")}
                        value={formData.religion}
                        onChange={(e) => setFormData({ ...formData, religion: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="assessmentNumber">{translatePage("Assessment Number (Optional)")}</Label>
                      <Input
                        id="assessmentNumber"
                        placeholder={translatePage("Enter assessment number")}
                        value={formData.assessmentNumber}
                        onChange={(e) => setFormData({ ...formData, assessmentNumber: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="boardingStatus">{translatePage("Boarding Status *")}</Label>
                      <Select value={formData.boardingStatus} onValueChange={(value) => setFormData({ ...formData, boardingStatus: value })} required>
                        <SelectTrigger id="boardingStatus">
                          <SelectValue placeholder={translatePage("Select boarding status")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="day_scholar">{translatePage("Day Scholar")}</SelectItem>
                          <SelectItem value="boarder">{translatePage("Boarder")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {houses.length > 0 && (
                      <div className="space-y-2">
                        <Label htmlFor="house">

                          {translatePage("House")} {formData.boardingStatus === "boarder" ? "*" : "(Optional)"}
                        </Label>
                        <Select 
                          value={formData.houseId} 
                          onValueChange={(value) => setFormData({ ...formData, houseId: value === "none" ? "" : value })}
                        >
                          <SelectTrigger id="house">
                            <SelectValue placeholder={translatePage("Select house")} />
                          </SelectTrigger>
                          <SelectContent>
                            {formData.boardingStatus !== "boarder" && (
                              <SelectItem value="none">{translatePage("No House")}</SelectItem>
                            )}
                            {houses.map((house) => (
                              <SelectItem key={house.id} value={house.id}>
                                <div className="flex items-center gap-2">
                                  {house.color && <div className="h-3 w-3 rounded-full" style={{ backgroundColor: house.color }} />}
                                  {house.name}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {formData.boardingStatus === "boarder" && (
                          <p className="text-xs text-muted-foreground">{translatePage("Boarders must be assigned to a house")}</p>
                        )}
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button type="button" variant="outline" onClick={() => setCurrentTab("basicA")}>{translatePage("Previous")}</Button>
                <Button type="button" onClick={() => setCurrentTab("transport")}>{translatePage("Next: Transport")}</Button>
              </div>
            </TabsContent>

            {/* Transport & Other Payments */}
            <TabsContent value="transport" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-2">
                    <Bus className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Transport")}</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="transportMode">{translatePage("How does learner get home? *")}</Label>
                      <Select
                        value={formData.transportMode}
                        onValueChange={(value) => {
                          setFormData({
                            ...formData,
                            transportMode: value,
                            transportRouteId: value === "walks" ? "" : formData.transportRouteId,
                            pickupPoint: value === "walks" ? "" : formData.pickupPoint,
                          });
                        }}
                      >
                        <SelectTrigger id="transportMode">
                          <SelectValue placeholder={translatePage("Select transport mode")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="walks">
                            <div className="flex items-center gap-2">
                              <PersonStanding className="h-4 w-4" />

                              {translatePage("Walks Home / Parent Picks Up")}
                            </div>
                          </SelectItem>
                          <SelectItem value="bus">
                            <div className="flex items-center gap-2">
                              <Bus className="h-4 w-4" />

                              {translatePage("School Bus")}
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {formData.transportMode === "bus" && (
                      <>
                        <div className="space-y-2">
                          <Label htmlFor="transportRoute">{translatePage("Route *")}</Label>
                          <Select
                            value={formData.transportRouteId}
                            onValueChange={(value) =>
                              setFormData({
                                ...formData,
                                transportRouteId: value,
                                pickupPoint: "",
                              })
                            }
                          >
                            <SelectTrigger id="transportRoute">
                              <SelectValue placeholder={translatePage("Select route")} />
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
                            <p className="text-xs text-muted-foreground">

                              {translatePage("No routes configured. Please add routes in Finance.")}
                            </p>
                          )}
                        </div>

                        {selectedRoute && selectedRoute.pickup_points.length > 0 && (
                          <div className="space-y-2">
                            <Label htmlFor="pickupPoint">{translatePage("Pickup Point *")}</Label>
                            <Select
                              value={formData.pickupPoint}
                              onValueChange={(value) => setFormData({ ...formData, pickupPoint: value })}
                            >
                              <SelectTrigger id="pickupPoint">
                                <SelectValue placeholder={translatePage("Select pickup point")} />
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
                            <Label htmlFor="pickupPointManual">{translatePage("Pickup Point")}</Label>
                            <Input
                              id="pickupPointManual"
                              value={formData.pickupPoint}
                              onChange={(e) => setFormData({ ...formData, pickupPoint: e.target.value })}
                              placeholder={translatePage("Enter pickup point")}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </div>

                  <LearnerOtherPaymentsSelector
                    selectedCategoryIds={formData.selectedOtherPaymentIds}
                    onSelectionChange={(ids) => setFormData({ ...formData, selectedOtherPaymentIds: ids })}
                    showTransportReminder={formData.transportMode === "bus"}
                    gradeId={formData.gradeId}
                  />
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button type="button" variant="outline" onClick={() => setCurrentTab("basicB")}>

                  {translatePage("Previous")}
                </Button>
                <Button type="button" onClick={() => setCurrentTab("parents")}>

                  {translatePage("Next: Parent Details")}
                </Button>
              </div>
            </TabsContent>

            {/* Parent Information */}
            <TabsContent value="parents" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <UsersIcon className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Parent/Guardian Information")}</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="parentFirstName">{translatePage("First Name")}</Label>
                      <Input
                        id="parentFirstName"
                        placeholder={translatePage("Enter first name")}
                        value={formData.parentFirstName}
                        onChange={(e) => setFormData({ ...formData, parentFirstName: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="parentLastName">{translatePage("Last Name")}</Label>
                      <Input
                        id="parentLastName"
                        placeholder={translatePage("Enter last name")}
                        value={formData.parentLastName}
                        onChange={(e) => setFormData({ ...formData, parentLastName: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="parentPhone">{translatePage("Phone Number")}</Label>
                      <Input
                        id="parentPhone"
                        placeholder="+254..."
                        value={formData.parentPhone}
                        onChange={(e) => setFormData({ ...formData, parentPhone: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="parentEmail">{translatePage("Email Address (Optional)")}</Label>
                      <Input
                        id="parentEmail"
                        type="email"
                        placeholder={translatePage("Enter email")}
                        value={formData.parentEmail}
                        onChange={(e) => setFormData({ ...formData, parentEmail: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="parentRelationship">{translatePage("Relationship to Learner *")}</Label>
                      <Select 
                        value={formData.parentRelationship} 
                        onValueChange={(value) => setFormData({ ...formData, parentRelationship: value })}
                        required
                      >
                        <SelectTrigger id="parentRelationship">
                          <SelectValue placeholder={translatePage("Select relationship")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mother">{translatePage("Mother")}</SelectItem>
                          <SelectItem value="father">{translatePage("Father")}</SelectItem>
                          <SelectItem value="guardian">{translatePage("Guardian")}</SelectItem>
                          <SelectItem value="grandparent">{translatePage("Grandparent")}</SelectItem>
                          <SelectItem value="uncle">{translatePage("Uncle")}</SelectItem>
                          <SelectItem value="aunt">{translatePage("Aunt")}</SelectItem>
                          <SelectItem value="sibling">{translatePage("Sibling")}</SelectItem>
                          <SelectItem value="other">{translatePage("Other")}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="parentAddress">{translatePage("Address")}</Label>
                      <Textarea
                        id="parentAddress"
                        placeholder={translatePage("Enter full address")}
                        value={formData.parentAddress}
                        onChange={(e) => setFormData({ ...formData, parentAddress: e.target.value })}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button type="button" variant="outline" onClick={() => setCurrentTab("transport")}>{translatePage("Previous")}</Button>
                <Button type="button" onClick={() => setCurrentTab("academic")}>{translatePage("Next: Academic Details")}</Button>
              </div>
            </TabsContent>

            {/* Academic Information */}
            <TabsContent value="academic" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <FileText className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Academic Information")}</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="grade">{translatePage("Grade *")}</Label>
                      <GradeSelect
                        grades={grades}
                        value={formData.gradeId}
                        onValueChange={(value) => setFormData({ ...formData, gradeId: value, streamId: "" })}
                        placeholder={translatePage("Select grade")}
                        loading={gradesLoading}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="stream">{translatePage("Stream *")}</Label>
                      <Select
                        value={formData.streamId}
                        onValueChange={(value) => setFormData({ ...formData, streamId: value })}
                        disabled={!formData.gradeId}
                        required
                      >
                        <SelectTrigger id="stream">
                          <SelectValue placeholder={!formData.gradeId ? "Select grade first" : "Select stream"} />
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
                    <div className="space-y-2">
                      <Label htmlFor="enrollmentDate">{translatePage("Enrollment Date")}</Label>
                      <Input
                        id="enrollmentDate"
                        type="date"
                        value={formData.enrollmentDate}
                        onChange={(e) => setFormData({ ...formData, enrollmentDate: e.target.value })}
                      />
                    </div>
                  </div>
                  
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button type="button" variant="outline" onClick={() => setCurrentTab("parents")}>{translatePage("Previous")}</Button>
                <Button type="button" onClick={() => setCurrentTab("previous")}>{translatePage("Next: Previous School")}</Button>
              </div>
            </TabsContent>

            {/* Previous School Information */}
            <TabsContent value="previous" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <FileText className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Previous School Information")}</h3>
                  </div>

                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="previousSchool">{translatePage("Previous School")}</Label>
                      <Input
                        id="previousSchool"
                        placeholder={translatePage("Enter previous school name")}
                        value={formData.previousSchool}
                        onChange={(e) => setFormData({ ...formData, previousSchool: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="previousGrade">{translatePage("Previous Grade")}</Label>
                      <Input
                        id="previousGrade"
                        placeholder={translatePage("Enter previous grade")}
                        value={formData.previousGrade}
                        onChange={(e) => setFormData({ ...formData, previousGrade: e.target.value })}
                      />
                    </div>
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="reasonForTransfer">{translatePage("Reason for Transfer")}</Label>
                      <Textarea
                        id="reasonForTransfer"
                        placeholder={translatePage("Enter reason for transferring schools")}
                        value={formData.reasonForTransfer}
                        onChange={(e) => setFormData({ ...formData, reasonForTransfer: e.target.value })}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button type="button" variant="outline" onClick={() => setCurrentTab("academic")}>

                  {translatePage("Previous")}
                </Button>
                <Button type="button" onClick={() => setCurrentTab("medical")}>

                  {translatePage("Next: Medical Info")}
                </Button>
              </div>
            </TabsContent>

            {/* Medical Information */}
            <TabsContent value="medical" className="space-y-4">
              <Card>
                <CardContent className="pt-6 space-y-4">
                  <div className="flex items-center gap-2 mb-4">
                    <Heart className="h-5 w-5 text-primary" />
                    <h3 className="font-semibold">{translatePage("Medical Information")}</h3>
                  </div>

                  <div className="grid gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="allergies">{translatePage("Allergies")}</Label>
                      <Input
                        id="allergies"
                        placeholder={translatePage("List any allergies")}
                        value={formData.allergies}
                        onChange={(e) => setFormData({ ...formData, allergies: e.target.value })}
                      />
                    </div>
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="emergencyContact">{translatePage("Emergency Contact Name")}</Label>
                        <Input
                          id="emergencyContact"
                          placeholder={translatePage("Enter contact name")}
                          value={formData.emergencyContact}
                          onChange={(e) => setFormData({ ...formData, emergencyContact: e.target.value })}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="emergencyPhone">{translatePage("Emergency Contact Phone")}</Label>
                        <Input
                          id="emergencyPhone"
                          placeholder="+254..."
                          value={formData.emergencyPhone}
                          onChange={(e) => setFormData({ ...formData, emergencyPhone: e.target.value })}
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="medicalInfo">{translatePage("Additional Medical Information")}</Label>
                      <Textarea
                        id="medicalInfo"
                        placeholder={translatePage("Any other medical conditions or notes...")}
                        value={formData.medicalInfo}
                        onChange={(e) => setFormData({ ...formData, medicalInfo: e.target.value })}
                        rows={4}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>

              <div className="flex justify-between">
                <Button type="button" variant="outline" onClick={() => setCurrentTab("previous")}>{translatePage("Previous")}</Button>
                <div className="flex gap-3">
                  <Button type="button" variant="outline" onClick={handleCancel} disabled={submitting}>

                    {translatePage("Cancel")}
                  </Button>
                  <Button type="submit" disabled={submitting}>
                    {submitting ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                        {translatePage("Adding Learner...")}
                      </>
                    ) : (
                      "Add Learner"
                    )}
                  </Button>
                </div>
              </div>
            </TabsContent>
          </Tabs>
      </form>
      </div>
    </DashboardLayout>
  );
}

