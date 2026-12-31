import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { azureApi } from "@/integrations/azure/client";
import { useLanguage } from "@/contexts/LanguageContext";

export default function Signout() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();

  useEffect(() => {
    const signOut = async () => {
      try {
        await azureApi.auth.signOut();
      } catch (error) {
        console.warn("Fallback signout failed:", error);
      }

      localStorage.removeItem("teacher_auth");
      localStorage.removeItem("learner_auth");
      localStorage.removeItem("remembered_username");
      localStorage.removeItem("LEARNER_SESSION_KEY");
      localStorage.removeItem("TEACHER_SESSION_KEY");
      localStorage.removeItem("LEARNER_PROFILE_CACHE_KEY");
      localStorage.removeItem("TEACHER_PROFILE_CACHE_KEY");
      navigate("/auth", { replace: true });
    };

    signOut();
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <p className="text-muted-foreground">{translatePage("Signing out...")}</p>
      </div>
    </div>
  );
}
