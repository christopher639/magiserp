import { useEffect, useState } from "react";
import { useNavigate, useOutletContext, useSearchParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useTheme } from "next-themes";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { LogOut, User, Moon, Palette, Shield, Sun, PenTool, Languages } from "lucide-react";
import { cn } from "@/lib/utils";
import { SignaturePad } from "@/components/SignaturePad";
import { useStaffSignatures } from "@/hooks/useStaffSignatures";
import { LanguageSelector } from "@/components/LanguageSelector";
import { useLanguage } from "@/contexts/LanguageContext";

interface OutletContext {
  teacher: any;
}

// Settings navigation items
const settingsNav = [
  { id: "appearance", name: "Appearance", icon: Palette },
  { id: "signature", name: "Signature", icon: PenTool },
  { id: "account", name: "Account", icon: User },
  { id: "security", name: "Security", icon: Shield },
];

export default function TeacherSettings() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { toast } = useToast();
  const { logout } = useAuth();
  const { teacher } = useOutletContext<OutletContext>();
  const { theme, setTheme } = useTheme();
  const [activeSection, setActiveSection] = useState("appearance");
  const { getSignature, uploadSignature, removeSignature } = useStaffSignatures();

  useEffect(() => {
    const requestedSection = searchParams.get("section");
    if (requestedSection && settingsNav.some((item) => item.id === requestedSection)) {
      setActiveSection(requestedSection);
    }
  }, [searchParams]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/", { replace: true });
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to logout"),
        variant: "destructive",
      });
    }
  };

  const renderContent = () => {
    switch (activeSection) {
      case "appearance":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Appearance")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Customize how the portal looks")}</p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  {theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}

                  {translatePage("Theme")}
                </CardTitle>
                <CardDescription>{translatePage("Choose your preferred theme")}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <Label htmlFor="dark-mode" className="flex flex-col gap-1">
                    <span>{translatePage("Dark Mode")}</span>
                    <span className="text-sm text-muted-foreground font-normal">

                      {translatePage("Toggle dark mode on or off")}
                    </span>
                  </Label>
                  <Switch
                    id="dark-mode"
                    checked={theme === "dark"}
                    onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
                  />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Languages className="h-5 w-5" />

                  {translatePage("Preferred Language")}
                </CardTitle>
                <CardDescription>{translatePage("Choose the language preference used across the dashboard and portals.")}</CardDescription>
              </CardHeader>
              <CardContent>
                <LanguageSelector inSettings />
              </CardContent>
            </Card>
          </div>
        );

      case "signature":
        const teacherSig = teacher ? getSignature("class_teacher", teacher.id) : undefined;
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Electronic Signature")}</h2>
              <p className="text-sm text-muted-foreground">

                {translatePage("Your signature will appear on printed report cards for learners in your assigned stream.")}
              </p>
            </div>
            {teacher && (
              <SignaturePad
                currentSignatureUrl={teacherSig?.signature_url}
                onSave={async (blob, fileName) => {
                  await uploadSignature("class_teacher", teacher.id, blob, fileName);
                }}
                onRemove={teacherSig ? () => removeSignature(teacherSig.id) : undefined}
                title={translatePage("My Signature")}
                description={translatePage("Draw or upload your signature for report cards")}
              />
            )}
          </div>
        );

      case "account":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Account Information")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Your login credentials")}</p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />

                  {translatePage("Login Details")}
                </CardTitle>
                <CardDescription>{translatePage("Your account credentials")}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 border rounded-lg">
                  <p className="text-sm text-muted-foreground">{translatePage("Employee Number (Username)")}</p>
                  <p className="font-medium">{teacher?.employee_number || "N/A"}</p>
                </div>
                <div className="p-4 border rounded-lg">
                  <p className="text-sm text-muted-foreground">{translatePage("ID Number (Password)")}</p>
                  <p className="font-medium">{teacher?.id_number ? "••••••••" : "N/A"}</p>
                </div>
                <p className="text-xs text-muted-foreground">

                  {translatePage("Contact the administrator to update your login credentials.")}
                </p>
              </CardContent>
            </Card>
          </div>
        );

      case "security":
        return (
          <div className="space-y-6">
            <div>
              <h2 className="text-lg font-semibold">{translatePage("Security")}</h2>
              <p className="text-sm text-muted-foreground">{translatePage("Manage your account security")}</p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />

                  {translatePage("Password")}
                </CardTitle>
                <CardDescription>{translatePage("Update your password for better security")}</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="space-y-0.5">
                    <p className="font-medium">{translatePage("Change Password")}</p>
                    <p className="text-sm text-muted-foreground">

                      {translatePage("Open password reset to set a new password")}
                    </p>
                  </div>
                  <Button onClick={() => navigate("/forgot-password")} variant="outline" size="sm">

                    {translatePage("Change Password")}
                  </Button>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <LogOut className="h-5 w-5" />

                  {translatePage("Sign Out")}
                </CardTitle>
                <CardDescription>{translatePage("Sign out of your teacher account")}</CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="destructive" onClick={handleLogout}>

                  {translatePage("Logout")}
                </Button>
              </CardContent>
            </Card>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="container mx-auto p-4 space-y-6">
      <div>
        <h1 className="text-xl font-bold">{translatePage("Settings")}</h1>
        <p className="text-sm text-muted-foreground">{translatePage("Manage your account settings")}</p>
      </div>

      {/* Settings Layout - Left Nav + Right Content */}
      <div className="flex flex-col lg:flex-row gap-6 lg:h-[calc(100vh-12rem)]">
        {/* Left Navigation - Fixed on large screens */}
        <Card className="lg:w-56 shrink-0 lg:sticky lg:top-0 lg:self-start bg-sidebar text-sidebar-foreground border-sidebar-border/30">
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
  );
}
