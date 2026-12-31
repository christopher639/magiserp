import { useState, useEffect } from "react";
import { Navigate } from "react-router-dom";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { School, Users, Bell, Shield, DollarSign, Image as ImageIcon, Loader2, X, Plus, Upload, Save, User, BellRing, CreditCard, UserPlus, Settings as SettingsIcon, GraduationCap, PenTool, MessageSquare, Phone, Moon, Sun, KeyRound, Languages } from "lucide-react";
import { Separator } from "@/components/ui/separator";
import { DiscountSettingsDialog } from "@/components/DiscountSettingsDialog";
import { SetFeeStructureDialogEnhanced } from "@/components/SetFeeStructureDialogEnhanced";
import { useDiscountSettings } from "@/hooks/useDiscountSettings";
import { useAdmissionNumberSettings } from "@/hooks/useAdmissionNumberSettings";
import { useToast } from "@/hooks/use-toast";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { TwoFactorSettingsCard } from "@/components/TwoFactorSettingsCard";
import { SystemUpdatesSettings } from "@/components/SystemUpdatesSettings";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { useVisitorAccess } from "@/hooks/useVisitorAccess";
import { useNotifications, requestNotificationPermission, isPushNotificationsEnabled, setPushNotificationsEnabled } from "@/hooks/useNotifications";
import { useSystemSettings } from "@/hooks/useSystemSettings";
import { cn } from "@/lib/utils";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SignaturePad } from "@/components/SignaturePad";
import { useStaffSignatures } from "@/hooks/useStaffSignatures";
import { useTheme } from "next-themes";
import { useAuth } from "@/contexts/AuthContext";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";

// Push Notification Toggle Component
const PushNotificationToggle = () => {
  const { t: translatePage } = useLanguage();
  const [enabled, setEnabled] = useState(isPushNotificationsEnabled());
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | "unsupported">("default");
  const { toast } = useToast();

  useEffect(() => {
    if ("Notification" in window) {
      setPermissionStatus(Notification.permission);
    } else {
      setPermissionStatus("unsupported");
    }
  }, []);

  const handleToggle = async () => {
    if (permissionStatus === "unsupported") {
      toast({
        title: translatePage("Not Supported"),
        description: translatePage("Your browser does not support push notifications."),
        variant: "destructive",
      });
      return;
    }

    if (!enabled) {
      const granted = await requestNotificationPermission();
      if (granted) {
        setPushNotificationsEnabled(true);
        setEnabled(true);
        setPermissionStatus("granted");
        toast({
          title: translatePage("Push Notifications Enabled"),
          description: translatePage("You will now receive browser notifications for important updates."),
        });
      } else {
        setPermissionStatus(Notification.permission);
        toast({
          title: translatePage("Permission Required"),
          description: translatePage("Please allow notifications in your browser to enable this feature."),
          variant: "destructive",
        });
      }
    } else {
      setPushNotificationsEnabled(false);
      setEnabled(false);
      toast({
        title: translatePage("Push Notifications Disabled"),
        description: translatePage("You will no longer receive browser notifications."),
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-muted rounded-lg">
            <BellRing className="h-5 w-5 text-muted-foreground" />
          </div>
          <div>
            <p className="font-medium">{translatePage("Browser Push Notifications")}</p>
            <p className="text-sm text-muted-foreground">
              {permissionStatus === "unsupported" 
                ? "Your browser does not support push notifications"
                : permissionStatus === "denied"
                ? "Notifications are blocked. Please update your browser settings."
                : enabled 
                ? "You will receive real-time notifications"
                : "Enable to receive real-time browser alerts"}
            </p>
          </div>
        </div>
        <Switch 
          checked={enabled && permissionStatus === "granted"}
          onCheckedChange={handleToggle}
          disabled={permissionStatus === "unsupported" || permissionStatus === "denied"}
        />
      </div>
      {permissionStatus === "denied" && (
        <div className="p-3 bg-destructive/10 text-destructive rounded-lg text-sm">

          {translatePage("Notifications are blocked by your browser. To enable them, click the lock icon in your browser's address bar and allow notifications for this site.")}
        </div>
      )}
    </div>
  );
};

interface HeroBackground {
  id: string;
  image_url: string;
  display_order: number;
  is_active: boolean;
}

// Settings navigation items
const settingsNav = [
  { id: "school-info", name: "School Info", icon: School },
  { id: "director", name: "Director", icon: User },
  { id: "hero-images", name: "Hero Images", icon: ImageIcon },
  { id: "payment", name: "Payment", icon: CreditCard },
  { id: "admissions", name: "Admissions", icon: UserPlus },
  { id: "users", name: "Users", icon: Users },
  { id: "account-creation", name: "Account Creation", icon: UserPlus },
  { id: "teacher-permissions", name: "Teacher Permissions", icon: GraduationCap },
  { id: "fees", name: "Fees", icon: DollarSign },
  { id: "signatures", name: "Signatures", icon: PenTool },
  { id: "notifications", name: "Notifications", icon: Bell },
  { id: "language", name: "Language", icon: Languages },
  { id: "security", name: "Security", icon: Shield },
  { id: "system-updates", name: "System Updates", icon: BellRing },
];

const FinanceSettingsSection = () => {
  const { t: translatePage } = useLanguage();
  const { user } = useAuth();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const handlePasswordChange = async () => {
    if (!password || !confirmPassword) {
      toast({
        title: translatePage("Required fields missing"),
        description: translatePage("Please fill in both password fields."),
        variant: "destructive",
      });
      return;
    }

    if (password.length < 8) {
      toast({
        title: translatePage("Password too short"),
        description: translatePage("Use at least 8 characters for a stronger password."),
        variant: "destructive",
      });
      return;
    }

    if (password !== confirmPassword) {
      toast({
        title: translatePage("Passwords do not match"),
        description: translatePage("Please verify both password entries are the same."),
        variant: "destructive",
      });
      return;
    }

    try {
      setSavingPassword(true);
      const { error } = await supabase.auth.updateUser({ password });

      if (error) throw error;

      setPassword("");
      setConfirmPassword("");
      toast({
        title: translatePage("Password updated"),
        description: translatePage("Your finance account password was changed successfully."),
      });
    } catch (error: any) {
      console.error("Finance settings password update error:", error);
      toast({
        title: translatePage("Password update failed"),
        description: error.message || "Unable to update your password right now.",
        variant: "destructive",
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{translatePage("Finance Account Settings")}</h2>
        <p className="text-sm text-muted-foreground">{translatePage("Manage your account security and preferred display")}</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}

            {translatePage("Appearance")}
          </CardTitle>
          <CardDescription>{translatePage("Choose how the finance portal looks on this device")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="font-medium">{translatePage("Dark mode")}</p>
              <p className="text-sm text-muted-foreground">{translatePage("Enable dark mode for the finance dashboard")}</p>
            </div>
            <Switch
              id="finance-dark-mode"
              checked={theme === "dark"}
              onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
            />
          </div>
        </CardContent>
      </Card>

      <TwoFactorSettingsCard />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />

            {translatePage("Change Password")}
          </CardTitle>
          <CardDescription>{translatePage("Update the password you use to sign in to the finance portal")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="finance-password">{translatePage("New Password")}</Label>
              <Input
                id="finance-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={translatePage("Enter new password")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="finance-confirm-password">{translatePage("Confirm Password")}</Label>
              <Input
                id="finance-confirm-password"
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={translatePage("Confirm new password")}
              />
            </div>
          </div>
          <Button onClick={handlePasswordChange} disabled={savingPassword}>
            {savingPassword ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                {translatePage("Updating...")}
              </>
            ) : (
              "Update Password"
            )}
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

// Users section component
const UsersSection = () => {
  const { t: translatePage } = useLanguage();
  const { canTeachersAddLearners, setTeachersCanAddLearners, isUpdating } = useSystemSettings();
  const teacherCanAdd = canTeachersAddLearners();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{translatePage("User Settings")}</h2>
        <p className="text-sm text-muted-foreground">{translatePage("Manage user-related settings")}</p>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>{translatePage("User Management")}</CardTitle>
          <CardDescription>{translatePage("Configure user roles and permissions")}</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground">

            {translatePage("Go to")} <a href="/users" className="text-foreground hover:underline font-medium">{translatePage("Users & Roles")}</a>  {translatePage("to manage users and their permissions.")}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-muted-foreground" />

            {translatePage("Teacher Portal Permissions")}
          </CardTitle>
          <CardDescription>{translatePage("Control what teachers can do in their portal")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 border rounded-lg">
            <div>
              <p className="font-medium">{translatePage("Allow Teachers to Add Learners")}</p>
              <p className="text-sm text-muted-foreground">

                {translatePage("When enabled, teachers can register new learners from their portal")}
              </p>
            </div>
            <Switch
              checked={teacherCanAdd}
              onCheckedChange={(checked) => setTeachersCanAddLearners(checked)}
              disabled={isUpdating}
            />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Signatures Section Component
const SignaturesSection = () => {
  const { t: translatePage } = useLanguage();
  const { getSignature, uploadSignature, removeSignature } = useStaffSignatures();
  const [teachers, setTeachers] = useState<Array<{ id: string; first_name: string; last_name: string }>>([]);
  const [headTeacherId, setHeadTeacherId] = useState<string>("none");
  const [savingHT, setSavingHT] = useState(false);
  const { toast } = useToast();
  const { schoolInfo, updateSchoolInfo } = useSchoolInfo();

  useEffect(() => {
    const fetchTeachers = async () => {
      const { data } = await supabase
        .from("teachers")
        .select("id, first_name, last_name")
        .eq("status", "active")
        .order("first_name");
      setTeachers(data || []);
    };
    fetchTeachers();
  }, []);

  useEffect(() => {
    if (schoolInfo?.head_teacher_id) {
      setHeadTeacherId(schoolInfo.head_teacher_id);
    }
  }, [schoolInfo]);

  const handleSaveHeadTeacher = async () => {
    setSavingHT(true);
    try {
      await updateSchoolInfo({ head_teacher_id: headTeacherId === "none" ? null : headTeacherId });
      toast({ title: translatePage("Success"), description: translatePage("Head teacher assigned successfully") });
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setSavingHT(false);
    }
  };

  const directorSig = getSignature("director", null);
  const headTeacherSig = headTeacherId !== "none" ? getSignature("head_teacher", headTeacherId) : undefined;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{translatePage("Electronic Signatures")}</h2>
        <p className="text-sm text-muted-foreground">

          {translatePage("Manage signatures that appear on printed report cards and documents.")}
        </p>
      </div>

      {/* Director Signature */}
      <SignaturePad
        currentSignatureUrl={directorSig?.signature_url}
        onSave={async (blob, fileName) => {
          await uploadSignature("director", null, blob, fileName);
        }}
        onRemove={directorSig ? () => removeSignature(directorSig.id) : undefined}
        title={translatePage("Director / Principal Signature")}
        description={translatePage("This signature appears on all learner report cards")}
      />

      {/* Head Teacher Assignment + Signature */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{translatePage("Head Teacher")}</CardTitle>
          <CardDescription>{translatePage("Assign a head teacher and manage their signature")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-end gap-3">
            <div className="flex-1 space-y-2">
              <Label>{translatePage("Head Teacher")}</Label>
              <Select value={headTeacherId} onValueChange={setHeadTeacherId}>
                <SelectTrigger>
                  <SelectValue placeholder={translatePage("Select head teacher")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{translatePage("Not assigned")}</SelectItem>
                  {teachers.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.first_name} {t.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleSaveHeadTeacher} disabled={savingHT} size="sm">
              {savingHT ? "Saving..." : "Save"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {headTeacherId !== "none" && (
        <SignaturePad
          currentSignatureUrl={headTeacherSig?.signature_url}
          onSave={async (blob, fileName) => {
            await uploadSignature("head_teacher", headTeacherId, blob, fileName);
          }}
          onRemove={headTeacherSig ? () => removeSignature(headTeacherSig.id) : undefined}
          title={translatePage("Head Teacher Signature")}
          description={translatePage("This signature appears on learner report cards")}
        />
      )}

      <Card>
        <CardContent className="pt-6">
          <div className="p-4 bg-muted rounded-lg">
            <p className="text-sm font-medium mb-1">{translatePage("Class Teacher Signatures")}</p>
            <p className="text-sm text-muted-foreground">

              {translatePage("Class teachers are assigned per stream via the stream edit dialog. Each class teacher can upload their signature from the Teacher Portal → Settings → Signature section.")}
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

// Notifications Section with SMS phone number setting
const NotificationsSection = () => {
  const { t: translatePage } = useLanguage();
  const { settings, getSetting, updateSetting, isUpdating } = useSystemSettings();
  const { toast } = useToast();
  
  const [phoneNumber, setPhoneNumber] = useState('');
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [notifyApplication, setNotifyApplication] = useState(true);
  const [notifyLearner, setNotifyLearner] = useState(true);
  const [notifyTeacher, setNotifyTeacher] = useState(true);
  const [notifyPayment, setNotifyPayment] = useState(true);
  const [saving, setSaving] = useState(false);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (settings.length > 0 && !initialized) {
      const s = getSetting('sms_notification_phone');
      if (s) {
        let phone = s.phone_number || '';
        if (phone.startsWith('+254')) phone = phone.slice(4);
        if (phone.startsWith('0')) phone = phone.slice(1);
        setPhoneNumber(phone);
        setSmsEnabled(s.enabled || false);
        setNotifyApplication(s.notify_new_application ?? true);
        setNotifyLearner(s.notify_new_learner ?? true);
        setNotifyTeacher(s.notify_new_teacher ?? true);
        setNotifyPayment(s.notify_fee_payment ?? true);
      }
      setInitialized(true);
    }
  }, [settings, initialized, getSetting]);

  const handleSaveSmsSettings = async () => {
    if (smsEnabled && phoneNumber.length !== 9) {
      toast({ title: translatePage("Invalid Phone Number"), description: translatePage("Please enter 9 digits after +254 (e.g., 712345678)"), variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await updateSetting('sms_notification_phone', {
        phone_number: `+254${phoneNumber}`,
        enabled: smsEnabled,
        notify_new_application: notifyApplication,
        notify_new_learner: notifyLearner,
        notify_new_teacher: notifyTeacher,
        notify_fee_payment: notifyPayment,
      });
    } catch (e) {
      // toast handled by hook
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{translatePage("Notification Settings")}</h2>
        <p className="text-sm text-muted-foreground">{translatePage("Configure how you receive notifications")}</p>
      </div>
      
      <Card>
        <CardHeader>
          <CardTitle>{translatePage("Push Notifications")}</CardTitle>
          <CardDescription>{translatePage("Manage browser push notification preferences")}</CardDescription>
        </CardHeader>
        <CardContent>
          <PushNotificationToggle />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MessageSquare className="h-5 w-5" />

            {translatePage("SMS Notifications")}
          </CardTitle>
          <CardDescription>

            {translatePage("Set a phone number to receive real-time SMS alerts about important system events")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between p-4 border rounded-lg">
            <div>
              <p className="font-medium">{translatePage("Enable SMS Notifications")}</p>
              <p className="text-sm text-muted-foreground">

                {translatePage("Receive instant SMS alerts for system activities")}
              </p>
            </div>
            <Switch checked={smsEnabled} onCheckedChange={setSmsEnabled} />
          </div>

          {smsEnabled && (
            <>
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />

                  {translatePage("Notification Phone Number")}
                </Label>
                <div className="flex items-center gap-2 max-w-sm">
                  <span className="text-sm font-medium bg-muted px-3 py-2 rounded-md border">+254</span>
                  <Input
                    value={phoneNumber}
                    onChange={(e) => {
                      // Strip any leading +254 or 0 prefix, keep only digits
                      let val = e.target.value.replace(/[^0-9]/g, '');
                      if (val.startsWith('254')) val = val.slice(3);
                      if (val.startsWith('0')) val = val.slice(1);
                      setPhoneNumber(val);
                    }}
                    placeholder="712345678"
                    maxLength={9}
                  />
                </div>
                <p className="text-xs text-muted-foreground">

                  {translatePage("Enter 9 digits after +254. This number will receive all enabled SMS alerts.")}
                </p>
                {phoneNumber && phoneNumber.length === 9 && (
                  <p className="text-xs text-emerald-600 font-medium">✓ +254{phoneNumber}</p>
                )}
              </div>

              <Separator />

              <div className="space-y-3">
                <Label className="text-base font-medium">{translatePage("Events to Notify")}</Label>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="text-sm font-medium">{translatePage("New Online Applications")}</p>
                      <p className="text-xs text-muted-foreground">{translatePage("When a new application is submitted online")}</p>
                    </div>
                    <Switch checked={notifyApplication} onCheckedChange={setNotifyApplication} />
                  </div>
                  <div className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="text-sm font-medium">{translatePage("New Learner Added")}</p>
                      <p className="text-xs text-muted-foreground">{translatePage("When a new learner is registered in the system")}</p>
                    </div>
                    <Switch checked={notifyLearner} onCheckedChange={setNotifyLearner} />
                  </div>
                  <div className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="text-sm font-medium">{translatePage("New Teacher Added")}</p>
                      <p className="text-xs text-muted-foreground">{translatePage("When a new teacher is added to the system")}</p>
                    </div>
                    <Switch checked={notifyTeacher} onCheckedChange={setNotifyTeacher} />
                  </div>
                  <div className="flex items-center justify-between p-3 border rounded-lg">
                    <div>
                      <p className="text-sm font-medium">{translatePage("Fee Payment Recorded")}</p>
                      <p className="text-xs text-muted-foreground">{translatePage("When a fee payment is recorded with learner name and amount")}</p>
                    </div>
                    <Switch checked={notifyPayment} onCheckedChange={setNotifyPayment} />
                  </div>
                </div>
              </div>
            </>
          )}

          <div className="flex justify-end pt-2">
            <Button onClick={handleSaveSmsSettings} disabled={saving || isUpdating}>
              {saving ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                  {translatePage("Saving...")}
                </>
              ) : (
                <>
                  <Save className="mr-2 h-4 w-4" />

                  {translatePage("Save SMS Settings")}
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

const AccountCreationSection = () => {
  const { t: translatePage } = useLanguage();
  const { getSetting, updateSetting, isUpdating } = useSystemSettings();
  const [enabled, setEnabled] = useState(true);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!initialized) {
      setEnabled(getSetting("signup_enabled")?.enabled !== false);
      setInitialized(true);
    }
  }, [getSetting, initialized]);

  const handleToggle = async (checked: boolean) => {
    setEnabled(checked);
    await updateSetting("signup_enabled", { enabled: checked });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold">{translatePage("Account Creation")}</h2>
        <p className="text-sm text-muted-foreground">{translatePage("Control whether new users can create accounts from the authentication page.")}</p>
      </div>
      <Card>
        <CardHeader>
          <CardTitle>{translatePage("Public sign up")}</CardTitle>
          <CardDescription>{translatePage("When disabled, the Create an account option disappears from the sign-in page and new signups are rejected.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between rounded-lg border p-4">
            <div>
              <p className="font-medium">{translatePage("Allow account creation")}</p>
              <p className="text-sm text-muted-foreground">{translatePage("The first account created is automatically assigned the admin role.")}</p>
            </div>
            <Switch checked={enabled} onCheckedChange={handleToggle} disabled={isUpdating} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
};
const Settings = () => {
  const { t: translatePage } = useLanguage();

  const [activeSection, setActiveSection] = useState("school-info");
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const [feeStructureDialogOpen, setFeeStructureDialogOpen] = useState(false);
  
  const { settings, loading, updateSettings } = useDiscountSettings();
  const { settings: admissionSettings, loading: admissionLoading, updateSettings: updateAdmissionSettings } = useAdmissionNumberSettings();
  const { schoolInfo, loading: schoolInfoLoading, updateSchoolInfo } = useSchoolInfo();
  const { toast } = useToast();
  const { checkAccess, isVisitor } = useVisitorAccess();
  const { user } = useAuth();
  const isFinanceUser = user?.role === "finance";
  
  const [admissionPrefix, setAdmissionPrefix] = useState("");
  const [admissionNumber, setAdmissionNumber] = useState("");
  const [admissionPadding, setAdmissionPadding] = useState("4");
  
  // School info form state
  const [savingSchoolInfo, setSavingSchoolInfo] = useState(false);
  const [logoPreview, setLogoPreview] = useState<string>("/placeholder.svg");
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [directorPhotoPreview, setDirectorPhotoPreview] = useState<string>("/placeholder.svg");
  const [directorPhotoFile, setDirectorPhotoFile] = useState<File | null>(null);
  
  const [schoolFormData, setSchoolFormData] = useState({
    school_name: "",
    motto: "",
    email: "",
    phone: "",
    address: "",
    director_name: "",
    director_email: "",
    director_phone: "",
    director_qualification: "",
    director_message: "",
    bank_name: "",
    bank_account_name: "",
    bank_account_number: "",
    bank_branch: "",
    mpesa_paybill: "",
    mpesa_account_name: "",
    payment_instructions: "",
    mission: "",
    vision: "",
    core_values: "",
  });
  
  // Hero background images state
  const [heroBackgrounds, setHeroBackgrounds] = useState<HeroBackground[]>([]);
  const [loadingBackgrounds, setLoadingBackgrounds] = useState(true);
  const [uploadingBackground, setUploadingBackground] = useState(false);

  // Get individual discount settings
  const staffDiscount = settings.find(s => s.discount_type === 'staff_parent');
  const siblingDiscount = settings.find(s => s.discount_type === 'sibling');
  const earlyPaymentDiscount = settings.find(s => s.discount_type === 'early_payment');
  const bursaryDiscount = settings.find(s => s.discount_type === 'bursary');

  // Update local state when admission settings load
  useEffect(() => {
    if (admissionSettings) {
      setAdmissionPrefix(admissionSettings.prefix || "");
      setAdmissionNumber(admissionSettings.current_number.toString());
      setAdmissionPadding(admissionSettings.padding.toString());
    }
  }, [admissionSettings]);

  // Update local state when school info loads
  useEffect(() => {
    if (schoolInfo) {
      setSchoolFormData({
        school_name: schoolInfo.school_name || "",
        motto: schoolInfo.motto || "",
        email: schoolInfo.email || "",
        phone: schoolInfo.phone || "",
        address: schoolInfo.address || "",
        director_name: schoolInfo.director_name || "",
        director_email: schoolInfo.director_email || "",
        director_phone: schoolInfo.director_phone || "",
        director_qualification: schoolInfo.director_qualification || "",
        director_message: schoolInfo.director_message || "",
        bank_name: schoolInfo.bank_name || "",
        bank_account_name: schoolInfo.bank_account_name || "",
        bank_account_number: schoolInfo.bank_account_number || "",
        bank_branch: schoolInfo.bank_branch || "",
        mpesa_paybill: schoolInfo.mpesa_paybill || "",
        mpesa_account_name: schoolInfo.mpesa_account_name || "",
        payment_instructions: schoolInfo.payment_instructions || "",
        mission: schoolInfo.mission || "",
        vision: schoolInfo.vision || "",
        core_values: schoolInfo.core_values || "",
      });
      if (schoolInfo.logo_url) {
        setLogoPreview(schoolInfo.logo_url);
      }
      if (schoolInfo.director_photo_url) {
        setDirectorPhotoPreview(schoolInfo.director_photo_url);
      }
    }
  }, [schoolInfo]);

  // Fetch hero backgrounds
  useEffect(() => {
    const fetchHeroBackgrounds = async () => {
      setLoadingBackgrounds(true);
      try {
        const { data, error } = await supabase
          .from("hero_backgrounds")
          .select("*")
          .order("display_order", { ascending: true });
        
        if (error) throw error;
        setHeroBackgrounds(data || []);
      } catch (error: any) {
        console.error("Error fetching hero backgrounds:", error);
      } finally {
        setLoadingBackgrounds(false);
      }
    };
    fetchHeroBackgrounds();
  }, []);

  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setLogoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleDirectorPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setDirectorPhotoFile(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setDirectorPhotoPreview(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSaveSchoolInfo = async () => {
    if (!checkAccess("update school information")) return;
    setSavingSchoolInfo(true);
    
    try {
      let logoUrl = schoolInfo?.logo_url;
      let directorPhotoUrl = schoolInfo?.director_photo_url;

      if (logoFile) {
        const validTypes = ['image/png', 'image/jpeg', 'image/jpg'];
        if (!validTypes.includes(logoFile.type)) {
          throw new Error('Please upload a PNG, JPG, or JPEG file');
        }

        if (logoFile.size > 5 * 1024 * 1024) {
          throw new Error('File size must be less than 5MB');
        }

        const fileExt = logoFile.name.split('.').pop();
        const fileName = `school-logo-${Date.now()}.${fileExt}`;
        const filePath = `logos/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(filePath, logoFile, {
            cacheControl: '3600',
            upsert: false
          });
        
        if (uploadError) throw uploadError;
        
        const { data: { publicUrl } } = supabase.storage
          .from('avatars')
          .getPublicUrl(filePath);
        
        logoUrl = publicUrl;
      }

      if (directorPhotoFile) {
        const validTypes = ['image/png', 'image/jpeg', 'image/jpg'];
        if (!validTypes.includes(directorPhotoFile.type)) {
          throw new Error('Please upload a PNG, JPG, or JPEG file for director photo');
        }

        if (directorPhotoFile.size > 5 * 1024 * 1024) {
          throw new Error('Director photo size must be less than 5MB');
        }

        const fileExt = directorPhotoFile.name.split('.').pop();
        const fileName = `director-photo-${Date.now()}.${fileExt}`;
        const filePath = `director/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('avatars')
          .upload(filePath, directorPhotoFile, {
            cacheControl: '3600',
            upsert: false
          });
        
        if (uploadError) throw uploadError;
        
        const { data: { publicUrl } } = supabase.storage
          .from('avatars')
          .getPublicUrl(filePath);
        
        directorPhotoUrl = publicUrl;
      }
      
      await updateSchoolInfo({
        ...schoolFormData,
        logo_url: logoUrl,
        director_photo_url: directorPhotoUrl,
      });
      
      setLogoFile(null);
      setDirectorPhotoFile(null);
      
      toast({
        title: translatePage("Success"),
        description: translatePage("School information updated successfully"),
      });
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setSavingSchoolInfo(false);
    }
  };

  const handleUploadHeroImage = async (file: File) => {
    if (!checkAccess("upload hero images")) return;
    
    if (heroBackgrounds.length >= 4) {
      toast({ 
        title: translatePage("Maximum reached"),
        description: translatePage("You can only have up to 4 hero background images. Delete one to add another."),
        variant: "destructive" 
      });
      return;
    }

    setUploadingBackground(true);
    try {
      const fileExt = file.name.split('.').pop();
      const fileName = `hero-background-${Date.now()}.${fileExt}`;
      
      const { data, error } = await supabase.storage
        .from('avatars')
        .upload(fileName, file, { upsert: true });
      
      if (error) throw error;
      
      const { data: { publicUrl } } = supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);
      
      const { data: newBackground, error: insertError } = await supabase
        .from("hero_backgrounds")
        .insert({
          image_url: publicUrl,
          display_order: heroBackgrounds.length,
          is_active: true
        })
        .select()
        .single();
      
      if (insertError) throw insertError;
      
      setHeroBackgrounds([...heroBackgrounds, newBackground]);
      toast({ title: translatePage("Success"), description: translatePage("Hero background image added") });
    } catch (error: any) {
      toast({ title: translatePage("Upload failed"), description: error.message, variant: "destructive" });
    } finally {
      setUploadingBackground(false);
    }
  };

  const handleDeleteHeroImage = async (id: string) => {
    if (!checkAccess("delete hero images")) return;
    try {
      const { error } = await supabase
        .from("hero_backgrounds")
        .delete()
        .eq("id", id);
      
      if (error) throw error;
      
      setHeroBackgrounds(heroBackgrounds.filter(bg => bg.id !== id));
      toast({ title: translatePage("Deleted"), description: translatePage("Hero background image removed") });
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    }
  };

  const handleToggleHeroActive = async (id: string, isActive: boolean) => {
    if (!checkAccess("update hero images")) return;
    try {
      const { error } = await supabase.from("hero_backgrounds").update({ is_active: isActive }).eq("id", id);
      if (error) throw error;
      setHeroBackgrounds(heroBackgrounds.map((bg) => bg.id === id ? { ...bg, is_active: isActive } : bg));
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    }
  };

  const handleToggleDiscount = async (discountType: string, currentEnabled: boolean) => {
    const discountToUpdate = settings.find(s => s.discount_type === discountType);
    if (!discountToUpdate) return;

    const updates = settings.map(s => ({
      discount_type: s.discount_type,
      percentage: s.percentage,
      is_enabled: s.discount_type === discountType ? !currentEnabled : s.is_enabled
    }));

    const success = await updateSettings(updates);
    if (success) {
      toast({
        title: translatePage("Discount Updated"),
        description: `${discountType.replace('_', ' ')} has been ${!currentEnabled ? 'enabled' : 'disabled'}`,
      });
    }
  };

  // Render content based on active section
  const renderContent = () => {
    if (isFinanceUser) {
      return <Navigate to="/profile" replace />;
    }

    switch (activeSection) {
      case "school-info":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("School Information")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Update your school's basic details and branding")}</p>
            </div>
            
            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Basic Information")}</CardTitle>
                <CardDescription>{translatePage("Update your school's basic details")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="school_name">{translatePage("School Name *")}</Label>
                  <Input
                    id="school_name"
                    value={schoolFormData.school_name}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, school_name: e.target.value })}
                    placeholder={translatePage("Enter school name")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="motto">{translatePage("School Motto")}</Label>
                  <Input
                    id="motto"
                    value={schoolFormData.motto}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, motto: e.target.value })}
                    placeholder={translatePage("Enter school motto")}
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="email">{translatePage("Email")}</Label>
                    <Input
                      id="email"
                      type="email"
                      value={schoolFormData.email}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, email: e.target.value })}
                      placeholder={translatePage("school@example.com")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="phone">{translatePage("Phone")}</Label>
                    <Input
                      id="phone"
                      value={schoolFormData.phone}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, phone: e.target.value })}
                      placeholder={translatePage("+254 XXX XXX XXX")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="address">{translatePage("Address")}</Label>
                  <Textarea
                    id="address"
                    value={schoolFormData.address}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, address: e.target.value })}
                    placeholder={translatePage("Enter school address")}
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{translatePage("School Logo")}</CardTitle>
                <CardDescription>{translatePage("Upload your school's logo (PNG, JPG, or JPEG - Max 5MB)")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-6">
                  <div className="flex-shrink-0">
                    <img 
                      src={logoPreview} 
                      alt={translatePage("School Logo")}
                      className="h-32 w-32 rounded-lg object-contain border border-border"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <Label htmlFor="logo" className="cursor-pointer">
                      <div className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
                        <Upload className="h-4 w-4" />
                        <span>{translatePage("Choose Logo")}</span>
                      </div>
                    </Label>
                    <Input
                      id="logo"
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      onChange={handleLogoChange}
                      className="hidden"
                    />
                    <p className="text-sm text-muted-foreground">

                      {translatePage("Recommended size: 200x200px")}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Mission, Vision & Values")}</CardTitle>
                <CardDescription>{translatePage("Define your school's purpose and principles")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="mission">{translatePage("Mission Statement")}</Label>
                  <Textarea
                    id="mission"
                    value={schoolFormData.mission}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, mission: e.target.value })}
                    placeholder={translatePage("Enter your school's mission statement")}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="vision">{translatePage("Vision Statement")}</Label>
                  <Textarea
                    id="vision"
                    value={schoolFormData.vision}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, vision: e.target.value })}
                    placeholder={translatePage("Enter your school's vision statement")}
                    rows={3}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="core_values">{translatePage("Core Values")}</Label>
                  <Textarea
                    id="core_values"
                    value={schoolFormData.core_values}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, core_values: e.target.value })}
                    placeholder={translatePage("Enter your school's core values (comma-separated)")}
                    rows={3}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={handleSaveSchoolInfo} disabled={savingSchoolInfo}>
                {savingSchoolInfo ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                    {translatePage("Saving...")}
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />

                    {translatePage("Save Changes")}
                  </>
                )}
              </Button>
            </div>
          </div>
        );

      case "director":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Director Information")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Manage director details and message")}</p>
            </div>
            
            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Director Profile")}</CardTitle>
                <CardDescription>{translatePage("Information about the school director")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center gap-6">
                  <div className="flex-shrink-0">
                    <img 
                      src={directorPhotoPreview} 
                      alt={translatePage("Director Photo")}
                      className="h-32 w-32 rounded-lg object-cover border border-border"
                    />
                  </div>
                  <div className="flex-1 space-y-2">
                    <Label htmlFor="director_photo" className="cursor-pointer">
                      <div className="flex items-center gap-2 text-muted-foreground hover:text-foreground">
                        <Upload className="h-4 w-4" />
                        <span>{translatePage("Choose Photo")}</span>
                      </div>
                    </Label>
                    <Input
                      id="director_photo"
                      type="file"
                      accept="image/png,image/jpeg,image/jpg"
                      onChange={handleDirectorPhotoChange}
                      className="hidden"
                    />
                    <p className="text-sm text-muted-foreground">

                      {translatePage("Recommended size: 400x400px")}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="director_name">{translatePage("Full Name")}</Label>
                    <Input
                      id="director_name"
                      value={schoolFormData.director_name}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, director_name: e.target.value })}
                      placeholder={translatePage("Director's full name")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="director_qualification">{translatePage("Qualification")}</Label>
                    <Input
                      id="director_qualification"
                      value={schoolFormData.director_qualification}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, director_qualification: e.target.value })}
                      placeholder={translatePage("e.g., PhD in Education")}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="director_email">{translatePage("Email")}</Label>
                    <Input
                      id="director_email"
                      type="email"
                      value={schoolFormData.director_email}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, director_email: e.target.value })}
                      placeholder={translatePage("director@school.com")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="director_phone">{translatePage("Phone")}</Label>
                    <Input
                      id="director_phone"
                      value={schoolFormData.director_phone}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, director_phone: e.target.value })}
                      placeholder={translatePage("+254 XXX XXX XXX")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="director_message">{translatePage("Welcome Message")}</Label>
                  <Textarea
                    id="director_message"
                    value={schoolFormData.director_message}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, director_message: e.target.value })}
                    placeholder={translatePage("Enter a welcome message from the director")}
                    rows={5}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={handleSaveSchoolInfo} disabled={savingSchoolInfo}>
                {savingSchoolInfo ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                    {translatePage("Saving...")}
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />

                    {translatePage("Save Changes")}
                  </>
                )}
              </Button>
            </div>
          </div>
        );

      case "hero-images":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Hero Background Images")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Manage the images shown on the public website hero section (max 4)")}</p>
            </div>
            
            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Current Images")}</CardTitle>
                <CardDescription>{translatePage("Toggle visibility or delete images")}</CardDescription>
              </CardHeader>
              <CardContent>
                {loadingBackgrounds ? (
                  <div className="flex justify-center py-8">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : heroBackgrounds.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">{translatePage("No hero images uploaded yet")}</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {heroBackgrounds.map((bg) => (
                      <div key={bg.id} className="relative group">
                        <img 
                          src={bg.image_url} 
                          alt={translatePage("Hero background")}
                          className="w-full h-32 object-cover rounded-lg border border-border"
                        />
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center gap-2">
                          <Switch
                            checked={bg.is_active}
                            onCheckedChange={(checked) => handleToggleHeroActive(bg.id, checked)}
                          />
                          <Button
                            variant="destructive"
                            size="icon"
                            onClick={() => handleDeleteHeroImage(bg.id)}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                        {!bg.is_active && (
                          <div className="absolute top-2 left-2 bg-yellow-500 text-white text-xs px-2 py-1 rounded">

                            {translatePage("Hidden")}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {heroBackgrounds.length < 4 && (
                  <div className="mt-4">
                    <Label htmlFor="hero-upload" className="cursor-pointer">
                      <div className="border-2 border-dashed border-border rounded-lg p-6 text-center hover:border-primary transition-colors">
                        {uploadingBackground ? (
                          <Loader2 className="h-8 w-8 animate-spin mx-auto text-muted-foreground" />
                        ) : (
                          <>
                            <Plus className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                            <p className="text-sm text-muted-foreground">{translatePage("Click to upload a new hero image")}</p>
                          </>
                        )}
                      </div>
                    </Label>
                    <Input
                      id="hero-upload"
                      type="file"
                      accept="image/*"
                      onChange={(e) => e.target.files?.[0] && handleUploadHeroImage(e.target.files[0])}
                      className="hidden"
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        );

      case "payment":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Payment Settings")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Configure bank and M-Pesa payment details")}</p>
            </div>
            
            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Bank Details")}</CardTitle>
                <CardDescription>{translatePage("Bank account information for fee payments")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bank_name">{translatePage("Bank Name")}</Label>
                    <Input
                      id="bank_name"
                      value={schoolFormData.bank_name}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, bank_name: e.target.value })}
                      placeholder={translatePage("Enter bank name")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bank_branch">{translatePage("Branch")}</Label>
                    <Input
                      id="bank_branch"
                      value={schoolFormData.bank_branch}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, bank_branch: e.target.value })}
                      placeholder={translatePage("Enter branch name")}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="bank_account_name">{translatePage("Account Name")}</Label>
                    <Input
                      id="bank_account_name"
                      value={schoolFormData.bank_account_name}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, bank_account_name: e.target.value })}
                      placeholder={translatePage("Enter account name")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="bank_account_number">{translatePage("Account Number")}</Label>
                    <Input
                      id="bank_account_number"
                      value={schoolFormData.bank_account_number}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, bank_account_number: e.target.value })}
                      placeholder={translatePage("Enter account number")}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{translatePage("M-Pesa Details")}</CardTitle>
                <CardDescription>{translatePage("M-Pesa paybill information for fee payments")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="mpesa_paybill">{translatePage("Paybill Number")}</Label>
                    <Input
                      id="mpesa_paybill"
                      value={schoolFormData.mpesa_paybill}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, mpesa_paybill: e.target.value })}
                      placeholder={translatePage("Enter paybill number")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="mpesa_account_name">{translatePage("Account Name")}</Label>
                    <Input
                      id="mpesa_account_name"
                      value={schoolFormData.mpesa_account_name}
                      onChange={(e) => setSchoolFormData({ ...schoolFormData, mpesa_account_name: e.target.value })}
                      placeholder={translatePage("Enter account name")}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="payment_instructions">{translatePage("Payment Instructions")}</Label>
                  <Textarea
                    id="payment_instructions"
                    value={schoolFormData.payment_instructions}
                    onChange={(e) => setSchoolFormData({ ...schoolFormData, payment_instructions: e.target.value })}
                    placeholder={translatePage("Enter payment instructions for parents")}
                    rows={4}
                  />
                </div>
              </CardContent>
            </Card>

            <div className="flex justify-end">
              <Button onClick={handleSaveSchoolInfo} disabled={savingSchoolInfo}>
                {savingSchoolInfo ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                    {translatePage("Saving...")}
                  </>
                ) : (
                  <>
                    <Save className="mr-2 h-4 w-4" />

                    {translatePage("Save Changes")}
                  </>
                )}
              </Button>
            </div>
          </div>
        );

      case "admissions":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Admission Settings")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Configure admission number format")}</p>
            </div>
            
            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Admission Number Format")}</CardTitle>
                <CardDescription>{translatePage("Configure how admission numbers are generated")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="admission_prefix">{translatePage("Prefix")}</Label>
                    <Input
                      id="admission_prefix"
                      value={admissionPrefix}
                      onChange={(e) => setAdmissionPrefix(e.target.value)}
                      placeholder={translatePage("e.g., ADM")}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="admission_number">{translatePage("Next Number")}</Label>
                    <Input
                      id="admission_number"
                      type="number"
                      value={admissionNumber}
                      onChange={(e) => setAdmissionNumber(e.target.value)}
                      placeholder="1"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="admission_padding">{translatePage("Padding (digits)")}</Label>
                    <Input
                      id="admission_padding"
                      type="number"
                      min="1"
                      max="10"
                      value={admissionPadding}
                      onChange={(e) => setAdmissionPadding(e.target.value)}
                      placeholder="4"
                    />
                  </div>
                </div>

                <div className="p-4 bg-muted rounded-lg">
                  <p className="text-sm font-medium">{translatePage("Preview")}</p>
                  <p className="text-lg font-mono">
                    {admissionPrefix}{String(parseInt(admissionNumber) || 1).padStart(parseInt(admissionPadding) || 4, '0')}
                  </p>
                </div>

                <Button 
                  onClick={() => updateAdmissionSettings({
                    prefix: admissionPrefix,
                    current_number: parseInt(admissionNumber) || 1,
                    padding: parseInt(admissionPadding) || 4
                  })}
                  disabled={admissionLoading}
                >
                  {admissionLoading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                      {translatePage("Saving...")}
                    </>
                  ) : (
                    <>
                      <Save className="mr-2 h-4 w-4" />

                      {translatePage("Save Admission Settings")}
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </div>
        );

      case "users":
        return <UsersSection />;

      case "teacher-permissions":
        return <UsersSection />;

      case "fees":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Fee Settings")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Configure fee structures and discounts")}</p>
            </div>
            
            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Fee Structure")}</CardTitle>
                <CardDescription>{translatePage("Set up fee structures for different grades")}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button onClick={() => setFeeStructureDialogOpen(true)}>
                  <DollarSign className="mr-2 h-4 w-4" />

                  {translatePage("Manage Fee Structures")}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Discount Settings")}</CardTitle>
                <CardDescription>{translatePage("Configure available discounts for learners")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {loading ? (
                  <div className="flex justify-center py-4">
                    <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
                  </div>
                ) : (
                  <div className="space-y-4">
                    {siblingDiscount && (
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <div>
                          <p className="font-medium">{translatePage("Sibling Discount")}</p>
                          <p className="text-sm text-muted-foreground">{siblingDiscount.percentage}{translatePage("% off for siblings")}</p>
                        </div>
                        <Switch
                          checked={siblingDiscount.is_enabled}
                          onCheckedChange={() => handleToggleDiscount('sibling', siblingDiscount.is_enabled)}
                        />
                      </div>
                    )}
                    
                    {earlyPaymentDiscount && (
                      <div className="flex items-center justify-between p-4 border rounded-lg">
                        <div>
                          <p className="font-medium">{translatePage("Early Payment Discount")}</p>
                          <p className="text-sm text-muted-foreground">{earlyPaymentDiscount.percentage}{translatePage("% off for early payments")}</p>
                        </div>
                        <Switch
                          checked={earlyPaymentDiscount.is_enabled}
                          onCheckedChange={() => handleToggleDiscount('early_payment', earlyPaymentDiscount.is_enabled)}
                        />
                      </div>
                    )}
                    
                    <Button variant="outline" onClick={() => setDiscountDialogOpen(true)}>

                      {translatePage("Manage Individual Learner Discounts")}
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        );


      case "signatures":
        return <SignaturesSection />;

      case "notifications":
        return <NotificationsSection />;

      case "language":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Language")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Choose your preferred language for this device")}</p>
            </div>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Languages className="h-5 w-5" />

                  {translatePage("Preferred Language")}
                </CardTitle>
                <CardDescription>{translatePage("Your choice is saved on this device and used across the dashboard and portals.")}</CardDescription>
              </CardHeader>
              <CardContent>
                <LanguageSelector inSettings />
              </CardContent>
            </Card>
          </div>
        );

      case "account-creation":
        return <AccountCreationSection />;


      case "security":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Security Settings")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Manage security and access controls")}</p>
            </div>
            
            <TwoFactorSettingsCard />


            <Card>
              <CardHeader>
                <CardTitle>{translatePage("Session Management")}</CardTitle>
                <CardDescription>{translatePage("Manage user sessions")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div>
                    <p className="font-medium">{translatePage("Active Sessions")}</p>
                    <p className="text-sm text-muted-foreground">{translatePage("View and manage active user sessions")}</p>
                  </div>
                  <Button variant="outline" disabled>

                    {translatePage("Coming Soon")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        );

      case "system-updates":
        return <SystemUpdatesSettings />;

      default:
        return null;
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl font-bold text-foreground">{translatePage("Settings")}</h1>
          <p className="text-sm text-muted-foreground">{translatePage("Manage system configuration, school information, and preferences")}</p>
        </div>

        {/* Settings Layout - Left Nav + Right Content */}
        <div className="flex flex-col lg:flex-row gap-6 lg:h-[calc(100vh-12rem)]">
          {/* Left Navigation - Fixed on large screens */}
          <Card className="lg:w-64 shrink-0 lg:sticky lg:top-0 lg:self-start bg-sidebar text-sidebar-foreground border-sidebar-border/30">
            <CardContent className="p-2">
              <nav className="space-y-1">
                {settingsNav.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setActiveSection(item.id)}
                    className={cn(
                      "w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors text-left",
                      activeSection === item.id
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-sidebar-accent/30 text-sidebar-foreground/80 hover:text-sidebar-foreground"
                    )}
                  >
                    <item.icon className="h-5 w-5 text-white" />
                    <span>{item.name}</span>
                  </button>
                ))}
              </nav>
            </CardContent>
          </Card>

          {/* Right Content - Scrollable */}
          <div className="flex-1 min-w-0 lg:overflow-y-auto lg:pr-2">
            {renderContent()}
          </div>
        </div>
      </div>

      {/* Dialogs */}
      <DiscountSettingsDialog
        open={discountDialogOpen}
        onOpenChange={setDiscountDialogOpen}
      />
      
      <SetFeeStructureDialogEnhanced
        open={feeStructureDialogOpen}
        onOpenChange={setFeeStructureDialogOpen}
      />
    </DashboardLayout>
  );
};

export default Settings;