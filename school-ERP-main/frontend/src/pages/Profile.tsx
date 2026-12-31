import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { SCHOOL_NAME } from "@/constants/school";
import { TwoFactorSettingsCard } from "@/components/TwoFactorSettingsCard";
import { Loader2, Upload, User, ShieldCheck, DollarSign, GraduationCap, Eye, KeyRound, Moon, Sun, ArrowLeft, WalletCards } from "lucide-react";
import { useTheme } from "next-themes";
import { useLanguage } from "@/contexts/LanguageContext";

function FinanceProfileLayout({ children }: { children: React.ReactNode }) {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { schoolInfo } = useSchoolInfo();
  const name = user?.data?.user_metadata?.full_name || user?.data?.email?.split("@")[0] || "Finance Officer";


  return (
    <div className="min-h-screen bg-muted/30">
      <header className="flex h-14 items-center gap-3 border-b bg-background px-4 md:h-16 md:px-6">
        <Button variant="ghost" size="icon" onClick={() => navigate("/finance-dashboard")} aria-label={translatePage("Back to finance dashboard")}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-foreground sm:h-10 sm:w-10">
          {schoolInfo?.logo_url ? (
            <img src={schoolInfo.logo_url} alt="" className="h-full w-full rounded-full object-contain p-1" />
          ) : (
            <WalletCards className="h-4 w-4 sm:h-5 sm:w-5" />
          )}
        </div>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">{SCHOOL_NAME}</h1>
          <p className="text-xs text-muted-foreground">{name}  {translatePage("· Finance account")}</p>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-4 py-6 md:px-6">{children}</main>
    </div>
  );
}

export default function Profile() {
  const { t: translatePage } = useLanguage();
  const { user } = useAuth();
  const { toast } = useToast();
  const { theme, setTheme } = useTheme();
  const isFinanceUser = user?.role === "finance";
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);

  useEffect(() => {
    if (user) {
      loadProfile();
    }
  }, [user]);

  const loadProfile = async () => {
    if (!user?.id) {
      toast({
        title: translatePage("Error"),
        description: translatePage("User session not found. Please log in again."),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);
      const { data, error } = await azureApi
        .from("profiles")
        .select("full_name, phone_number, avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (error) {
        console.error("Profile load error:", error);
        // Create profile if it doesn't exist
        const { error: insertError } = await azureApi
          .from("profiles")
          .insert({
            id: user.id,
            full_name: user.data?.email || "",
            phone_number: "",
            avatar_url: null,
          });
        
        if (!insertError) {
          setFullName(user.data?.email || "");
          setPhoneNumber("");
          setAvatarUrl("");
        }
      } else if (data) {
        setFullName(data.full_name || "");
        setPhoneNumber(data.phone_number || "");
        setAvatarUrl(data.avatar_url || "");
      } else {
        // Profile doesn't exist, use email as fallback
        setFullName(user.data?.email || "");
      }
    } catch (error: any) {
      console.error("Profile load error:", error);
      toast({
        title: translatePage("Error loading profile"),
        description: error.message || "Failed to load profile data",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!user?.id) {
      toast({
        title: translatePage("Error"),
        description: translatePage("User session not found. Please log in again."),
        variant: "destructive",
      });
      return;
    }

    try {
      setUploading(true);
      const file = e.target.files?.[0];
      if (!file) return;

      // Check file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        toast({
          title: translatePage("Error"),
          description: translatePage("File size must be less than 10MB"),
          variant: "destructive",
        });
        return;
      }

      // Upload to Azure Storage
      const fileExt = file.name.split(".").pop();
      const fileName = `${user.id}/${Date.now()}.${fileExt}`;

      const { error: uploadError } = await azureApi.storage
        .from("avatars")
        .upload(fileName, file, { upsert: true });

      if (uploadError) throw uploadError;

      // Get public URL
      const { data: { publicUrl } } = azureApi.storage
        .from("avatars")
        .getPublicUrl(fileName);

      // Update profile
      const { error: updateError } = await azureApi
        .from("profiles")
        .update({ avatar_url: publicUrl })
        .eq("id", user.id);

      if (updateError) throw updateError;

      setAvatarUrl(publicUrl);
      toast({
        title: translatePage("Success"),
        description: translatePage("Profile picture updated successfully"),
      });
    } catch (error: any) {
      console.error("Avatar upload error:", error);
      toast({
        title: translatePage("Error uploading avatar"),
        description: error.message || "Failed to upload profile picture",
        variant: "destructive",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!user?.id) {
      toast({
        title: translatePage("Error"),
        description: translatePage("User session not found. Please log in again."),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);

      const { error } = await azureApi
        .from("profiles")
        .update({
          full_name: fullName.trim(),
          phone_number: phoneNumber.trim(),
        })
        .eq("id", user.id);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Profile updated successfully"),
      });
    } catch (error: any) {
      console.error("Profile update error:", error);
      toast({
        title: translatePage("Error updating profile"),
        description: error.message || "Failed to update profile",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFinancePasswordChange = async () => {
    if (!newPassword || !confirmPassword) {
      toast({
        title: translatePage("Required fields missing"),
        description: translatePage("Please enter and confirm your new password."),
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 8) {
      toast({
        title: translatePage("Password too short"),
        description: translatePage("Use at least 8 characters for a stronger password."),
        variant: "destructive",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: translatePage("Passwords do not match"),
        description: translatePage("Check that both password fields are identical."),
        variant: "destructive",
      });
      return;
    }

    try {
      setPasswordLoading(true);
      const { error } = await azureApi.auth.updateUser({ password: newPassword });

      if (error) throw error;

      setNewPassword("");
      setConfirmPassword("");
      toast({
        title: translatePage("Password updated"),
        description: translatePage("Your finance account password was changed successfully."),
      });
    } catch (error: any) {
      console.error("Finance password update error:", error);
      toast({
        title: translatePage("Password update failed"),
        description: error.message || "Unable to update your password right now.",
        variant: "destructive",
      });
    } finally {
      setPasswordLoading(false);
    }
  };

  const getInitials = () => {
    if (!fullName) {
      // Try to use email first letter
      if (user?.data?.email) {
        return user.data.email[0].toUpperCase();
      }
      return "U";
    }
    return fullName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const getRoleInfo = () => {
    const role = user?.role;
    if (!role) return { badge: null, description: "", permissions: [] };
    
    const roleConfig: Record<string, { 
      icon: React.ReactNode; 
      className: string;
      label: string;
      description: string;
      permissions: string[];
    }> = {
      admin: { 
        icon: <ShieldCheck className="h-3 w-3" />, 
        className: "bg-primary text-primary-foreground",
        label: "Administrator",
        description: "Full system access with complete control over all features and data.",
        permissions: [
          "Manage all users, learners, teachers, and staff",
          "Configure system settings and school information",
          "Full access to financial data and reports",
          "Create, edit, and delete all records",
          "View all analytics and activity logs"
        ]
      },
      finance: { 
        icon: <DollarSign className="h-3 w-3" />, 
        className: "border-border text-foreground bg-muted/50",
        label: "Finance Officer",
        description: "Access to financial management features only.",
        permissions: [
          "Manage fee structures and payments",
          "Generate and manage invoices",
          "Record fee transactions",
          "View learner financial data",
          "Access financial reports"
        ]
      },
      teacher: { 
        icon: <GraduationCap className="h-3 w-3" />, 
        className: "border-blue-500 text-blue-600 bg-blue-50 dark:bg-blue-950",
        label: "Teacher",
        description: "Access to teaching and performance management features.",
        permissions: [
          "Record learner performance marks",
          "Manage assigned learning areas",
          "Create and manage assignments",
          "View learner academic data",
          "Access teacher portal"
        ]
      },
      learner: { 
        icon: <User className="h-3 w-3" />, 
        className: "border-orange-500 text-orange-600 bg-orange-50 dark:bg-orange-950",
        label: "Learner",
        description: "Access to personal academic and fee information.",
        permissions: [
          "View own performance records",
          "Access personal fee information",
          "View assignments and submissions",
          "Access AI tutor for learning",
          "Update own profile"
        ]
      },
      parent: { 
        icon: <User className="h-3 w-3" />, 
        className: "border-teal-500 text-teal-600 bg-teal-50 dark:bg-teal-950",
        label: "Parent/Guardian",
        description: "Access to children's academic and fee information.",
        permissions: [
          "View children's performance records",
          "Access children's fee information",
          "Communicate with school",
          "View children's assignments",
          "Update own profile"
        ]
      },
    };
    
    const config = roleConfig[role] || roleConfig.learner;
    
    return {
      badge: (
        <Badge variant="outline" className={`gap-1 whitespace-nowrap ${config.className}`}>
          {config.icon}
          {config.label}
        </Badge>
      ),
      description: config.description,
      permissions: config.permissions,
      icon: config.icon,
      className: config.className,
      label: config.label
    };
  };

  // Get role information for display
  const roleInfo = getRoleInfo();

  const ProfileLayout = isFinanceUser ? FinanceProfileLayout : DashboardLayout;

  return (
    <ProfileLayout>
      <div className={isFinanceUser ? "space-y-4" : "space-y-6"}>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground">{translatePage("My Profile")}</h1>
          </div>
          {roleInfo.badge}
        </div>

        <div className={isFinanceUser ? "grid gap-4 md:grid-cols-3" : "grid gap-6 md:grid-cols-3"}>
          {/* Profile Picture Card */}
          <Card>
            <CardHeader className={isFinanceUser ? "p-4 pb-3" : undefined}>
              <CardTitle>{translatePage("Profile Picture")}</CardTitle>
              <CardDescription>{translatePage("Update your profile picture")}</CardDescription>
            </CardHeader>
            <CardContent className={isFinanceUser ? "space-y-3 p-4 pt-0" : "space-y-4"}>
              <div className="flex flex-col items-center gap-3">
                <Avatar className={isFinanceUser ? "h-24 w-24" : "h-32 w-32"}>
                  <AvatarImage src={avatarUrl} />
                  <AvatarFallback className="text-2xl">
                    {getInitials()}
                  </AvatarFallback>
                </Avatar>
                <div className="w-full">
                  <Label htmlFor="avatar-upload" className="cursor-pointer">
                    <div className="flex items-center justify-center gap-2 rounded-lg border-2 border-dashed border-border p-3 hover:border-primary transition-colors">
                      {uploading ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Upload className="h-5 w-5" />
                      )}
                      <span className="text-sm">
                        {uploading ? "Uploading..." : "Upload Photo"}
                      </span>
                    </div>
                    <Input
                      id="avatar-upload"
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleAvatarUpload}
                      disabled={uploading}
                    />
                  </Label>
                  <p className="text-xs text-muted-foreground mt-2 text-center">

                    {translatePage("PNG, JPG up to 10MB")}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Personal Information Card */}
          <Card className="md:col-span-2">
            <CardHeader className={isFinanceUser ? "p-4 pb-3" : undefined}>
              <CardTitle>{translatePage("Personal Information")}</CardTitle>
              <CardDescription>{translatePage("Update your account details")}</CardDescription>
            </CardHeader>
            <CardContent className={isFinanceUser ? "p-4 pt-0" : undefined}>
              <form onSubmit={handleUpdateProfile} className={isFinanceUser ? "space-y-3" : "space-y-4"}>
                <div className="space-y-2">
                  <Label htmlFor="email">{translatePage("Email")}</Label>
                  <Input
                    id="email"
                    type="email"
                    value={user?.data?.email || ""}
                    disabled
                    className="bg-muted"
                  />
                  <p className="text-xs text-muted-foreground">

                    {translatePage("Email cannot be changed")}
                  </p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="fullName">{translatePage("Full Name")}</Label>
                  <Input
                    id="fullName"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder={translatePage("Enter your full name")}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="phoneNumber">{translatePage("Phone Number")}</Label>
                  <Input
                    id="phoneNumber"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder={translatePage("Enter your phone number")}
                  />
                </div>

                <Button type="submit" disabled={loading} size="sm">
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                      {translatePage("Updating...")}
                    </>
                  ) : (
                    "Update Profile"
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>

        {isFinanceUser && (
          <Card>
            <CardHeader className="p-4 pb-3">
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" />

                {translatePage("Finance Account Security")}
              </CardTitle>
              <CardDescription>{translatePage("Manage your sign-in security and personal preferences")}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 p-4 pt-0">
              <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
                <div className="space-y-2">
                  <Label htmlFor="finance-new-password">{translatePage("New Password")}</Label>
                  <Input
                    id="finance-new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={translatePage("Enter a new password")}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="finance-confirm-password">{translatePage("Confirm Password")}</Label>
                  <Input
                    id="finance-confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={translatePage("Confirm your password")}
                  />
                </div>
                <Button type="button" size="sm" onClick={handleFinancePasswordChange} disabled={passwordLoading}>
                  {passwordLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <KeyRound className="mr-2 h-4 w-4" />}
                  {passwordLoading ? "Updating..." : "Change Password"}
                </Button>
              </div>

              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="flex items-center gap-3">
                  {theme === "dark" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
                  <div>
                    <p className="font-medium">{translatePage("Dark mode")}</p>
                    <p className="text-sm text-muted-foreground">{translatePage("Use the darker interface for easier night viewing")}</p>
                  </div>
                </div>
                <Button
                  type="button"
                  variant={theme === "dark" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
                >
                  {theme === "dark" ? "On" : "Off"}
                </Button>
              </div>
              <TwoFactorSettingsCard />
            </CardContent>
          </Card>
        )}
      </div>
    </ProfileLayout>
  );
}
