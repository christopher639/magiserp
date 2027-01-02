import { createContext, useContext, useState, useEffect, useRef, ReactNode } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { generateUUID } from "@/lib/utils";
import {
  LEARNER_FORCE_PASSWORD_CHANGE_KEY,
  LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY,
  LEARNER_PROFILE_CACHE_KEY,
  LEARNER_SESSION_EXP_KEY,
  LEARNER_SESSION_KEY,
  TEACHER_PROFILE_CACHE_KEY,
  TEACHER_SESSION_EXP_KEY,
  TEACHER_SESSION_KEY,
} from "@/constants/sessionKeys";

type UserRole = "admin" | "teacher" | "learner" | "parent" | "student" | "finance" | "developer";
type LoginResult = { success: boolean; role: string | null; error?: string };

interface AuthUser {
  id: string;
  role: UserRole;
  data: any;
}

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string, silent?: boolean) => Promise<LoginResult>;
  loginAdmin: (email: string, password: string) => Promise<LoginResult>;
  loginTeacher: (tscNumber: string, idNumber: string) => Promise<LoginResult>;
  loginLearner: (admissionNumber: string, birthCertificate: string) => Promise<LoginResult>;
  validateCredentials: (username: string, password: string) => Promise<{ success: boolean; role: string | null; userType: string | null }>;
  logout: (silent?: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);


const hasDefaultLearnerPassword = (profile: any) => {
  const admission = String(profile?.admission_number || "").trim().toLowerCase();
  const password = String(profile?.birth_certificate_number || "").trim().toLowerCase();
  return Boolean(admission) && admission === password;
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const sessionCheckRef = useRef<Promise<void> | null>(null);

  useEffect(() => {
    if (!sessionCheckRef.current) {
      sessionCheckRef.current = checkSession();
    }
  }, []);

  const checkSession = async () => {
    try {
      // Check for admin/regular user session
      const { data: { session } } = await azureApi.auth.getSession();
      
      if (session?.user) {
        const { data: roleData } = await azureApi
          .from("user_roles")
          .select("role")
          .eq("user_id", session.user.id)
          .maybeSingle();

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
        const { data: learnerSessionRows } = await (azureApi as any).rpc("validate_learner_session", {
          p_session_token: learnerToken,
        });
        const learnerSession = learnerSessionRows?.[0] || null;

        if (learnerSession && learnerSession.learner) {
          const learnerProfile = typeof learnerSession.learner === "string"
            ? JSON.parse(learnerSession.learner)
            : learnerSession.learner;
          localStorage.setItem(LEARNER_PROFILE_CACHE_KEY, JSON.stringify(learnerProfile));
          if (learnerSession.expires_at) {
            localStorage.setItem(LEARNER_SESSION_EXP_KEY, learnerSession.expires_at);
          }
          if (hasDefaultLearnerPassword(learnerProfile)) {
            localStorage.setItem(LEARNER_FORCE_PASSWORD_CHANGE_KEY, "1");
            if (!localStorage.getItem(LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY)) {
              localStorage.setItem(LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY, "0");
            }
          } else {
            localStorage.removeItem(LEARNER_FORCE_PASSWORD_CHANGE_KEY);
            localStorage.removeItem(LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY);
          }
          setUser({
            id: learnerProfile.id,
            role: "learner",
            data: learnerProfile,
          });
          setLoading(false);
          return;
        } else {
          localStorage.removeItem(LEARNER_SESSION_KEY);
          localStorage.removeItem(LEARNER_PROFILE_CACHE_KEY);
          localStorage.removeItem(LEARNER_SESSION_EXP_KEY);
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
          localStorage.setItem(TEACHER_PROFILE_CACHE_KEY, JSON.stringify(teacherProfile));
          if (teacherSession.expires_at) {
            localStorage.setItem(TEACHER_SESSION_EXP_KEY, teacherSession.expires_at);
          }
          setUser({
            id: teacherProfile.id,
            role: "teacher",
            data: teacherProfile,
          });
          setLoading(false);
          return;
        } else {
          localStorage.removeItem(TEACHER_SESSION_KEY);
          localStorage.removeItem(TEACHER_PROFILE_CACHE_KEY);
          localStorage.removeItem(TEACHER_SESSION_EXP_KEY);
        }
      }

      setLoading(false);
    } catch (error) {
      console.error("Session check error:", error);
      setLoading(false);
    }
  };

  const loginAdmin = async (email: string, password: string, silent = false) => {
    try {
      const { data, error } = await azureApi.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) return { success: false, role: null, error: error.message };

      if (data?.user) {
        const role = data.role as UserRole | undefined;
        if (role) {
          setUser({
            id: data.user.id,
            role,
            data: data.user,
          });

          await azureApi.from("activity_logs").insert({
            action: "login",
            entity_type: "authentication",
            entity_name: data.user.email,
            user_id: data.user.id,
            user_name: data.user.email,
            user_role: role,
          });

          if (!silent) {
            toast({
              title: "Welcome!",
              description: "Successfully logged in",
            });
          }

          return { success: true, role };
        }
        return { success: false, role: null, error: "Your account has no assigned role." };
      }

      return { success: false, role: null, error: "Authentication service returned no user." };
    } catch (error: any) {
      console.error("Admin login error:", error);
      return { success: false, role: null, error: error?.message || "Authentication service unavailable." };
    }
  };

  const loginLearner = async (admissionNumber: string, birthCertificate: string, silent = false) => {
    try {
      const trimmedAdmission = admissionNumber.trim();
      const trimmedPassword = birthCertificate.trim();
      const usedDefaultPassword = trimmedAdmission.toLowerCase() === trimmedPassword.toLowerCase();

        const sessionToken = `learner_${generateUUID()}`;
        
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24);

      const { data: learnerData, error: learnerError } = await (azureApi as any).rpc("login_learner_with_session", {
        p_admission: trimmedAdmission,
        p_password: trimmedPassword,
        p_session_token: sessionToken,
        p_expires_at: expiresAt.toISOString(),
      });

      if (!learnerError && learnerData && learnerData.length > 0) {
        const learnerProfile = learnerData[0];
        const learner = learnerProfile;

        localStorage.setItem(LEARNER_SESSION_KEY, sessionToken);
        localStorage.setItem(LEARNER_PROFILE_CACHE_KEY, JSON.stringify(learnerProfile));
        localStorage.setItem(LEARNER_SESSION_EXP_KEY, learnerProfile.expires_at || expiresAt.toISOString());
        if (usedDefaultPassword || hasDefaultLearnerPassword(learnerProfile)) {
          localStorage.setItem(LEARNER_FORCE_PASSWORD_CHANGE_KEY, "1");
          localStorage.setItem(LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY, "0");
        } else {
          localStorage.removeItem(LEARNER_FORCE_PASSWORD_CHANGE_KEY);
          localStorage.removeItem(LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY);
        }
        setUser({ id: learner.id, role: "learner", data: learnerProfile });

        await azureApi.from("activity_logs").insert({
          action: "login",
          entity_type: "authentication",
          entity_name: `${learnerProfile.first_name} ${learnerProfile.last_name}`,
          entity_id: learner.id,
          user_name: `${learnerProfile.first_name} ${learnerProfile.last_name}`,
          user_role: "learner",
        });

        if (!silent) {
          toast({
            title: "Welcome!",
            description: `Welcome back, ${learnerProfile.first_name}`,
          });
        }

        return { success: true, role: "learner" as UserRole };
      }

      return { success: false, role: null, error: learnerError?.message };
    } catch (error: any) {
      console.error("Learner login error:", error);
      return { success: false, role: null, error: error?.message };
    }
  };

  const loginTeacher = async (employeeNumber: string, idNumber: string, silent = false) => {
    try {
      // Use secure RPC function to validate teacher credentials
      const sessionToken = `teacher_${generateUUID()}`;
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 24);

      const { data: teacherResults, error: teacherError } = await (azureApi as any)
        .rpc("login_teacher_with_session", {
          p_employee_number: employeeNumber.trim(),
          p_id_number: idNumber.trim(),
          p_session_token: sessionToken,
          p_expires_at: expiresAt.toISOString(),
        });
      const teacherData = teacherResults?.[0] || null;

      if (teacherError) {
        return { success: false, role: null, error: teacherError.message };
      }

      if (teacherData) {
          localStorage.setItem(TEACHER_SESSION_KEY, sessionToken);
          localStorage.setItem(TEACHER_PROFILE_CACHE_KEY, JSON.stringify(teacherData));
          localStorage.setItem(TEACHER_SESSION_EXP_KEY, teacherData.expires_at || expiresAt.toISOString());
          setUser({ id: teacherData.id, role: "teacher", data: teacherData });

          await azureApi.from("activity_logs").insert({
            action: "login",
            entity_type: "authentication",
            entity_name: `${teacherData.first_name} ${teacherData.last_name}`,
            entity_id: teacherData.id,
            user_name: `${teacherData.first_name} ${teacherData.last_name}`,
            user_role: "teacher",
          });

          if (!silent) {
            toast({
              title: "Welcome!",
              description: `Welcome back, ${teacherData.first_name}`,
            });
          }

          return { success: true, role: "teacher" as UserRole };
      }

      return { success: false, role: null };
    } catch (error: any) {
      console.error("Teacher login error:", error);
      return { success: false, role: null, error: error?.message || "Authentication service unavailable." };
    }
  };

  const login = async (username: string, password: string, silent = false) => {
    try {
      if (sessionCheckRef.current) await sessionCheckRef.current;
      setLoading(true);
      const normalizedUsername = username.trim();

      if (!normalizedUsername.includes("@")) {
        // Try teacher login first (TSC/employee number + ID number)
        const teacherResult = await loginTeacher(normalizedUsername, password, true);
        if (teacherResult.success) {
          if (!silent) {
            toast({
              title: "Welcome!",
              description: "Successfully logged in as Teacher",
            });
          }
          return teacherResult;
        }

        // Try learner login (admission number + admission number)
        const learnerResult = await loginLearner(normalizedUsername, password, true);
        if (learnerResult.success) {
          if (!silent) {
            toast({
              title: "Welcome!",
              description: "Successfully logged in as Learner",
            });
          }
          return learnerResult;
        }

        if (learnerResult.error) {
          const description = learnerResult.error.toLowerCase().includes("does not exist")
            ? "The learner login database migration has not been installed. Run npm run migrate:postgres in the backend, then try again."
            : learnerResult.error;
          toast({
            title: "Learner login unavailable",
            description,
            variant: "destructive",
          });
          return { success: false, role: null, error: description };
        }

        if (teacherResult.error) {
          toast({
            title: "Teacher login unavailable",
            description: teacherResult.error,
            variant: "destructive",
          });
          return { success: false, role: null, error: teacherResult.error };
        }
      }

      if (normalizedUsername.includes("@")) {
        // Staff sign-in requires email; portal usernames use their dedicated login procedures.
        const adminResult = await loginAdmin(normalizedUsername, password, true);
        if (adminResult.success) {
          if (!silent) {
            toast({
              title: "Welcome!",
              description: "Successfully logged in",
            });
          }
          return adminResult;
        }
        if (adminResult.error) {
          const invalidCredentials = adminResult.error.toLowerCase().includes("invalid email or password");
          const description = invalidCredentials
            ? "Invalid credentials. Please verify your username and password."
            : adminResult.error;
          toast({
            title: "Login Failed",
            description,
            variant: "destructive",
          });
          return { success: false, role: null, error: adminResult.error };
        }
      }

      // Only show error after trying all authentication methods
      toast({
        title: "Login Failed",
        description: "Invalid credentials. Please verify your username and password.",
        variant: "destructive",
      });
      return { success: false, role: null, error: "Invalid credentials." };
    } catch (error: any) {
      const message = error?.message || "Authentication service unavailable.";
      toast({
        title: "Error",
        description: message,
        variant: "destructive",
      });
      return { success: false, role: null, error: message };
    } finally {
      setLoading(false);
    }
  };

  // Validate credentials WITHOUT creating a session (for 2FA flow)
  const validateCredentials = async (username: string, password: string): Promise<{ success: boolean; role: string | null; userType: string | null }> => {
    try {
      if (sessionCheckRef.current) await sessionCheckRef.current;
      const normalizedUsername = username.trim();
      let teacherLoginError: string | undefined;

      if (!normalizedUsername.includes("@")) {
        const { data: teacherResults, error: teacherError } = await azureApi
          .rpc("validate_teacher_credentials", {
            _employee_number: normalizedUsername,
            _id_number: password.trim(),
          });
        const teacherData = teacherResults?.[0] || null;

        if (teacherData) {
          return { success: true, role: "teacher", userType: "teacher" };
        }
        teacherLoginError = teacherError?.message;

        const { data: learnerData, error: learnerError } = await azureApi
          .rpc("validate_learner_credentials", {
            _admission: normalizedUsername,
            _birth: password.trim(),
          });

        if (learnerData && learnerData.length > 0) {
          return { success: true, role: "learner", userType: "learner" };
        }
        if (learnerError) {
          toast({
            title: "Learner login unavailable",
            description: learnerError.message,
            variant: "destructive",
          });
          return { success: false, role: null, userType: null };
        }
        if (teacherLoginError) {
          toast({
            title: "Teacher login unavailable",
            description: teacherLoginError,
            variant: "destructive",
          });
          return { success: false, role: null, userType: null };
        }

        toast({
          title: "Login Failed",
          description: "Invalid credentials. Please verify your username and password.",
          variant: "destructive",
        });
        return { success: false, role: null, userType: null };
      }

      // Check admin credentials (verify by signing in briefly, then signing out)
      const { data, error } = await azureApi.auth.signInWithPassword({
        email: normalizedUsername.toLowerCase(),
        password,
      });

      if (error) {
        const description = error.message.toLowerCase().includes("invalid email or password")
          ? "Invalid credentials. Please verify your username and password."
          : error.message;
        toast({
          title: "Login Failed",
          description,
          variant: "destructive",
        });
        return { success: false, role: null, userType: null };
      }

      if (data?.user) {
        // IMPORTANT: while authenticated, read activation + role (RLS may require auth)
        const { data: profileData, error: profileError } = await azureApi
          .from("profiles")
          .select("is_activated, activation_status")
          .eq("id", data.user.id)
          .maybeSingle();

        if (profileError) {
          await azureApi.auth.signOut();
          throw profileError;
        }

        if (profileData && profileData.is_activated === false) {
          await azureApi.auth.signOut();
          toast({
            title: "Account Pending",
            description: "Your account is pending admin approval. Please wait for activation.",
            variant: "destructive",
          });
          return { success: false, role: null, userType: null };
        }

        const { data: roleData, error: roleError } = await azureApi
          .from("user_roles")
          .select("role")
          .eq("user_id", data.user.id)
          .maybeSingle();

        // Sign out after we’ve read what we need (this function should not keep a session)
        await azureApi.auth.signOut();

        if (roleError) {
          toast({
            title: "Unable to verify your account",
            description: roleError.message,
            variant: "destructive",
          });
          return { success: false, role: null, userType: null };
        }

        if (roleData?.role) {
          return { success: true, role: roleData.role, userType: "admin" };
        }

        // No role assigned (treat as failed login)
        toast({
          title: "Login Failed",
          description: "Your account is not assigned a role yet. Please contact admin.",
          variant: "destructive",
        });
        return { success: false, role: null, userType: null };
      }

      toast({
        title: "Login Failed",
        description: "Invalid credentials. Please verify your username and password.",
        variant: "destructive",
      });
      return { success: false, role: null, userType: null };
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
      return { success: false, role: null, userType: null };
    }
  };

  const logout = async (silent = false) => {
    const learnerToken = localStorage.getItem(LEARNER_SESSION_KEY);
    const teacherToken = localStorage.getItem(TEACHER_SESSION_KEY);
    const cleanupTasks: Promise<void>[] = [];

    const revokePortalSession = (procedure: string, sessionToken: string, label: string) => {
      cleanupTasks.push((async () => {
        try {
          const { error } = await (azureApi as any).rpc(procedure, {
            p_session_token: sessionToken,
          });
          if (error) console.warn(`Unable to delete ${label} session on logout:`, error);
        } catch (error) {
          console.warn(`Unable to delete ${label} session on logout:`, error);
        }
      })());
    };

    if (learnerToken) {
      revokePortalSession("delete_learner_session", learnerToken, "learner");
    }
    if (teacherToken) {
      revokePortalSession("delete_teacher_session", teacherToken, "teacher");
    }

    const authSignOutTask = azureApi.auth.signOut().then(({ error }) => {
      if (error) console.warn("Staff sign-out failed during logout:", error);
    }).catch((error) => {
      console.warn("Staff sign-out failed during logout:", error);
    });

    localStorage.removeItem(LEARNER_SESSION_KEY);
    localStorage.removeItem(LEARNER_PROFILE_CACHE_KEY);
    localStorage.removeItem(LEARNER_SESSION_EXP_KEY);
    localStorage.removeItem(LEARNER_FORCE_PASSWORD_CHANGE_KEY);
    localStorage.removeItem(LEARNER_FORCE_PASSWORD_PROMPT_SHOWN_KEY);

    localStorage.removeItem(TEACHER_SESSION_KEY);
    localStorage.removeItem(TEACHER_PROFILE_CACHE_KEY);
    localStorage.removeItem(TEACHER_SESSION_EXP_KEY);
    localStorage.removeItem("remembered_username");
    setUser(null);

    if (!silent) {
      toast({
        title: "Logged Out",
        description: "You have been logged out successfully",
      });
    }

    await Promise.all([...cleanupTasks, authSignOutTask]);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginAdmin, loginTeacher, loginLearner, validateCredentials, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}
