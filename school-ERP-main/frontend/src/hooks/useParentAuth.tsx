import { useState, useEffect } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { generateUUID } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

const SESSION_KEY = "learner_session";

export function useParentAuth() {
  const { t } = useLanguage();
  const [learner, setLearner] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    checkSession();
  }, []);

  const checkSession = async () => {
    try {
      const sessionToken = localStorage.getItem(SESSION_KEY);
      if (!sessionToken) {
        setLoading(false);
        return;
      }

      const { data: sessionRows } = await (azureApi as any).rpc("validate_parent_session", {
        p_session_token: sessionToken,
      });
      const session = sessionRows?.[0] || null;

      if (session) {
        setLearner(session.learner);
      } else {
        localStorage.removeItem(SESSION_KEY);
      }
    } catch (error) {
      console.error("Session check error:", error);
      localStorage.removeItem(SESSION_KEY);
    } finally {
      setLoading(false);
    }
  };

  const login = async (admissionNumber: string, password: string) => {
    try {
      setLoading(true);

      const sessionToken = `parent_${generateUUID()}`;
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      const { data: loginRows, error: sessionError } = await (azureApi as any).rpc("login_parent_with_session", {
        p_admission_number: admissionNumber.trim(),
        p_password: password,
        p_session_token: sessionToken,
        p_expires_at: expiresAt.toISOString(),
      });

      if (sessionError) throw sessionError;
      const loginResult = loginRows?.[0] || null;
      if (!loginResult?.learner) {
        toast({
          title: t("Login Failed"),
          description: t("Invalid admission number or password"),
          variant: "destructive",
        });
        return false;
      }

      localStorage.setItem(SESSION_KEY, sessionToken);
      setLearner(loginResult.learner);

      toast({
        title: t("Success"),
        description: t("Welcome to the Parent Portal"),
      });

      return true;
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      return false;
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    try {
      const sessionToken = localStorage.getItem(SESSION_KEY);
      if (sessionToken) {
        await (azureApi as any).rpc("delete_parent_session", {
          p_session_token: sessionToken,
        });
      }
      localStorage.removeItem(SESSION_KEY);
      setLearner(null);
      toast({
        title: t("Logged Out"),
        description: t("You have been logged out successfully"),
      });
    } catch (error: any) {
      console.error("Logout error:", error);
    }
  };

  return { learner, loading, login, logout };
}
