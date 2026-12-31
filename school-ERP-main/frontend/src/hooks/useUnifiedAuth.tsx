import { useState, useEffect } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { LEARNER_SESSION_KEY, TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { generateUUID } from "@/lib/utils";
import { useLanguage } from "@/contexts/LanguageContext";

type UserRole = "admin" | "teacher" | "learner" | "parent";

interface AuthUser {
  id: string;
  role: UserRole;
  data: any;
}

export function useUnifiedAuth() {
  const { t } = useLanguage();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    checkSession();
  }, []);

  const checkSession = async () => {
    try {
      // Check for admin/regular user session
      const { data: { session } } = await azureApi.auth.getSession();
      
      if (session?.user) {
        // Check user role
        const { data: roleData } = await azureApi
          .from("user_roles")
          .select("role")
          .eq("user_id", session.user.id)
          .single();

        if (roleData) {
          setUser({
            id: session.user.id,
            role: roleData.role as UserRole,
            data: session.user,
          });
          setLoading(false);
          return;
        }
      }

      // Check for learner session
      const learnerToken = localStorage.getItem(LEARNER_SESSION_KEY);
      if (learnerToken) {
        const { data: learnerSession } = await (azureApi as any)
          .rpc("validate_learner_session", { p_session_token: learnerToken })
          .maybeSingle();

        if (learnerSession && learnerSession.learner) {
          setUser({
            id: learnerSession.learner.id,
            role: "learner",
            data: learnerSession.learner,
          });
          setLoading(false);
          return;
        } else {
          // Cleanup invalid token
          localStorage.removeItem(LEARNER_SESSION_KEY);
        }
      }

      // Check for teacher session
      const teacherToken = localStorage.getItem(TEACHER_SESSION_KEY);
      if (teacherToken) {
        const { data: teacherSessionRows } = await (azureApi as any).rpc("validate_teacher_session", {
          p_session_token: teacherToken,
        });
        const teacherSession = teacherSessionRows?.[0] || null;

        if (teacherSession && teacherSession.teacher) {
          const teacherProfile = typeof teacherSession.teacher === "string"
            ? JSON.parse(teacherSession.teacher)
            : teacherSession.teacher;
          setUser({
            id: teacherProfile.id,
            role: "teacher",
            data: teacherProfile,
          });
          setLoading(false);
          return;
        } else {
          localStorage.removeItem(TEACHER_SESSION_KEY);
        }
      }

      setLoading(false);
    } catch (error) {
      console.error("Session check error:", error);
      setLoading(false);
    }
  };

  const unifiedLogin = async (username: string, password: string) => {
    try {
      setLoading(true);
      const uname = username.trim();
      const pwd = password.trim();

      // Try admin login (email format)
      if (uname.includes("@")) {
        const { data, error } = await azureApi.auth.signInWithPassword({
          email: uname.toLowerCase(),
          password: pwd,
        });

        if (!error && data.user) {
          const { data: roleData } = await azureApi
            .from("user_roles")
            .select("role")
            .eq("user_id", data.user.id)
            .single();

          if (roleData) {
            setUser({
              id: data.user.id,
              role: roleData.role as UserRole,
              data: data.user,
            });

            // Log login activity
            await azureApi.from("activity_logs").insert({
              action: "login",
              entity_type: "authentication",
              entity_name: data.user.email,
              user_id: data.user.id,
              user_name: data.user.email,
              user_role: roleData.role,
            });

            toast({
              title: t("Welcome!"),
              description: t("Successfully logged in"),
            });

            return { success: true, role: roleData.role };
          }
        }
      }

      // Try learner login (admission number + admission number)
      if (uname.toLowerCase() === pwd.toLowerCase()) {
        // Block deactivated learners with a clear message
        const { data: portalStatus } = await (azureApi as any).rpc("get_learner_portal_status", {
          p_admission: uname,
        });

        if (portalStatus && portalStatus !== "not_found" && portalStatus !== "active") {
          toast({
            title: t("Portal Closed"),
            description: t("This learner account is no longer active. Please contact the school administration."),
            variant: "destructive",
          });
          return { success: false, role: null };
        }

        const { data: learnerData, error: learnerError } = await azureApi
          .rpc("validate_learner_credentials", {
            _admission: uname,
            _birth: uname,
          });


        if (!learnerError && learnerData && learnerData.length > 0) {
          const learner = learnerData[0];
          const sessionToken = `learner_${generateUUID()}`;
          
          // Set session to expire in 24 hours
          const expiresAt = new Date();
          expiresAt.setHours(expiresAt.getHours() + 24);

          const { data: loginRows, error: sessionError } = await (azureApi as any).rpc("login_learner_with_session", {
            p_admission: uname,
            p_password: pwd,
            p_session_token: sessionToken,
            p_expires_at: expiresAt.toISOString(),
          });

          const learnerProfile = loginRows?.[0] || learner;
          if (!sessionError && learnerProfile) {
            localStorage.setItem(LEARNER_SESSION_KEY, sessionToken);
            setUser({ id: learner.id, role: "learner", data: learnerProfile });

            // Log login activity
            await azureApi.from("activity_logs").insert({
              action: "login",
              entity_type: "authentication",
              entity_name: `${learnerProfile.first_name} ${learnerProfile.last_name}`,
              entity_id: learner.id,
              user_name: `${learnerProfile.first_name} ${learnerProfile.last_name}`,
              user_role: "learner",
            });

            toast({
              title: t("Welcome!"),
              description: `${t("Welcome back")}, ${learnerProfile.first_name}`,
            });

            return { success: true, role: "learner" };
          }
        }
      }

      // Try teacher login via secure RPC
      const sessionToken = `teacher_${generateUUID()}`;
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      const { data: teacherResults } = await (azureApi as any)
        .rpc("login_teacher_with_session", {
          p_employee_number: uname,
          p_id_number: pwd,
          p_session_token: sessionToken,
          p_expires_at: expiresAt.toISOString(),
        });
      const teacherData = teacherResults?.[0] || null;

      if (teacherData) {
        localStorage.setItem(TEACHER_SESSION_KEY, sessionToken);
        setUser({ id: teacherData.id, role: "teacher", data: teacherData });

        // Log login activity
        await azureApi.from("activity_logs").insert({
          action: "login",
          entity_type: "authentication",
          entity_name: `${teacherData.first_name} ${teacherData.last_name}`,
          entity_id: teacherData.id,
          user_name: `${teacherData.first_name} ${teacherData.last_name}`,
          user_role: "teacher",
        });

        toast({
          title: t("Welcome!"),
          description: `${t("Welcome back")}, ${teacherData.first_name}`,
        });

        return { success: true, role: "teacher" };
      }

      // No match found
      toast({
        title: t("Login Failed"),
        description: t("Invalid credentials. Please check your username and password."),
        variant: "destructive",
      });

      return { success: false, role: null };
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
      return { success: false, role: null };
    } finally {
      setLoading(false);
    }
  };

  const loginLearner = async (admissionNumber: string, birthCertificate: string) => {
    return await unifiedLogin(admissionNumber, birthCertificate);
  };

  const loginTeacher = async (employeeNumber: string, idNumber: string) => {
    return await unifiedLogin(employeeNumber, idNumber);
  };

  const loginAdmin = async (email: string, password: string) => {
    return await unifiedLogin(email, password);
  };

  const logout = async () => {
    try {
      const learnerToken = localStorage.getItem(LEARNER_SESSION_KEY);
      const teacherToken = localStorage.getItem(TEACHER_SESSION_KEY);

      if (learnerToken) {
        await (azureApi as any).rpc("delete_learner_session", {
          p_session_token: learnerToken,
        });
        localStorage.removeItem(LEARNER_SESSION_KEY);
      }

      if (teacherToken) {
        await (azureApi as any).rpc("delete_teacher_session", {
          p_session_token: teacherToken,
        });
        localStorage.removeItem(TEACHER_SESSION_KEY);
      }

      await azureApi.auth.signOut();
      setUser(null);

      toast({
        title: t("Logged Out"),
        description: t("You have been logged out successfully"),
      });
    } catch (error: any) {
      console.error("Logout error:", error);
    }
  };

  return {
    user,
    loading,
    unifiedLogin,
    loginLearner,
    loginTeacher,
    loginAdmin,
    logout,
  };
}
