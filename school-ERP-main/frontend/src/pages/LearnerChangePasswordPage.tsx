import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useAuth } from "@/contexts/AuthContext";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { ArrowLeft, Eye, EyeOff, KeyRound } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export default function LearnerChangePasswordPage() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const learnerId = user?.data?.id || localStorage.getItem("learner_id") || "";

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!learnerId) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Unable to identify learner account"),
        variant: "destructive",
      });
      return;
    }

    if (newPassword !== confirmPassword) {
      toast({
        title: translatePage("Error"),
        description: translatePage("New passwords do not match"),
        variant: "destructive",
      });
      return;
    }

    if (newPassword.length < 6) {
      toast({
        title: translatePage("Error"),
        description: translatePage("Password must be at least 6 characters"),
        variant: "destructive",
      });
      return;
    }

    try {
      setLoading(true);

      const sessionToken = localStorage.getItem(LEARNER_SESSION_KEY);
      if (!sessionToken) throw new Error("Learner session has expired. Please log in again.");

      const { error } = await (azureApi as any).rpc("change_learner_password_by_session", {
        p_session_token: sessionToken,
        p_current_password: currentPassword.trim(),
        p_new_password: newPassword,
      });

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Password changed successfully"),
      });

      localStorage.removeItem("learner_force_password_change");
      localStorage.removeItem("learner_force_password_prompt_shown");
      const cachedLearnerRaw = localStorage.getItem("learner_profile_cache");
      if (cachedLearnerRaw) {
        try {
          const cachedLearner = JSON.parse(cachedLearnerRaw);
          const updatedLearner = { ...cachedLearner, birth_certificate_number: newPassword };
          localStorage.setItem("learner_profile_cache", JSON.stringify(updatedLearner));
        } catch {
          // Ignore invalid cached learner payload
        }
      }

      navigate("/learner-portal/settings");
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-6 space-y-6">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={() => navigate("/learner-portal/settings")}>
          <ArrowLeft className="h-4 w-4 mr-1" />

          {translatePage("Back to Settings")}
        </Button>
      </div>

      <Card className="max-w-xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <KeyRound className="h-5 w-5" />

            {translatePage("Change Password")}
          </CardTitle>
          <CardDescription>

            {translatePage("Update your login credentials. You will use this password next time you log in.")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="currentPassword">{translatePage("Current Password")}</Label>
              <div className="relative">
                <Input
                  id="currentPassword"
                  type={showCurrent ? "text" : "password"}
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0"
                  onClick={() => setShowCurrent(!showCurrent)}
                >
                  {showCurrent ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="newPassword">{translatePage("New Password")}</Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showNew ? "text" : "password"}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0"
                  onClick={() => setShowNew(!showNew)}
                >
                  {showNew ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">{translatePage("Confirm New Password")}</Label>
              <div className="relative">
                <Input
                  id="confirmPassword"
                  type={showConfirm ? "text" : "password"}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  required
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-0 top-0"
                  onClick={() => setShowConfirm(!showConfirm)}
                >
                  {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => navigate("/learner-portal/settings")}>

                {translatePage("Cancel")}
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Updating..." : "Change Password"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
