import { useEffect, useRef, useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useOptionalAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

const TIMEOUT_DURATION = 10 * 60 * 1000; // 10 minutes of inactivity
const WARNING_BEFORE_TIMEOUT = 1 * 60 * 1000; // Show warning 1 minute before timeout
const CHECK_INTERVAL = 15 * 1000; // Re-evaluate idle state every 15s
const LAST_ACTIVITY_KEY = "app_last_activity_at";

const readLastActivity = (): number => {
  const raw = localStorage.getItem(LAST_ACTIVITY_KEY);
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) ? value : 0;
};

const writeLastActivity = (ts: number) => {
  try {
    localStorage.setItem(LAST_ACTIVITY_KEY, String(ts));
  } catch {
    /* storage unavailable - fall back to in-memory timers */
  }
};

export function useSessionTimeout() {
  const { t } = useLanguage();
  const auth = useOptionalAuth();
  const user = auth?.user ?? null;
  const logout = auth?.logout ?? (async (_silent?: boolean) => {});
  const navigate = useNavigate();
  const { toast } = useToast();
  const userRef = useRef(user);
  userRef.current = user;

  const [showWarning, setShowWarning] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const loggingOutRef = useRef(false);
  const lastUserIdRef = useRef<string | null>(null);
  const showWarningRef = useRef(false);

  useEffect(() => {
    showWarningRef.current = showWarning;
  }, [showWarning]);

  const handleLogout = useCallback(async () => {
    if (loggingOutRef.current) return;
    loggingOutRef.current = true;
    const expiredUser = user;
    setShowWarning(false);
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    await logout(true);
    if (userRef.current && userRef.current !== expiredUser) return;
    toast({
      title: t("Session Expired"),
      description: t("You have been logged out due to inactivity."),
      variant: "destructive",
    });
    navigate("/auth");
  }, [logout, navigate, toast, user]);

  const markActivity = useCallback(() => {
    writeLastActivity(Date.now());
  }, []);

  const extendSession = useCallback(() => {
    markActivity();
    setShowWarning(false);
  }, [markActivity]);

  useEffect(() => {
    if (!user) {
      setShowWarning(false);
      loggingOutRef.current = false;
      if (lastUserIdRef.current !== null) {
        // Explicit sign-out: drop the stored idle marker
        lastUserIdRef.current = null;
        localStorage.removeItem(LAST_ACTIVITY_KEY);
      }
      return;
    }

    // A newly signed-in user always starts with a fresh idle window.
    if (lastUserIdRef.current !== null && lastUserIdRef.current !== user.id) {
      markActivity();
    }
    lastUserIdRef.current = user.id;

    // If the app was closed/left idle, the stored timestamp survives reloads.
    const stored = readLastActivity();
    if (stored && Date.now() - stored >= TIMEOUT_DURATION) {
      handleLogout();
      return;
    }
    if (!stored) markActivity();

    const events = ["mousedown", "mousemove", "keydown", "scroll", "touchstart", "click"];
    const handleActivity = () => {
      if (showWarningRef.current) return; // require explicit "stay signed in"
      markActivity();
    };
    events.forEach((event) => document.addEventListener(event, handleActivity, { passive: true }));

    const evaluate = () => {
      const last = readLastActivity() || Date.now();
      const idle = Date.now() - last;

      if (idle >= TIMEOUT_DURATION) {
        handleLogout();
        return;
      }
      if (idle >= TIMEOUT_DURATION - WARNING_BEFORE_TIMEOUT) {
        setShowWarning(true);
        setTimeRemaining(Math.max(0, Math.ceil((TIMEOUT_DURATION - idle) / 1000)));
      } else {
        setShowWarning(false);
      }
    };

    evaluate();
    const interval = setInterval(evaluate, CHECK_INTERVAL);
    const tick = setInterval(() => {
      if (showWarningRef.current) evaluate();
    }, 1000);

    // Catch tabs that were backgrounded/suspended and cross-tab activity
    const onVisibility = () => {
      if (document.visibilityState === "visible") evaluate();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", onVisibility);

    return () => {
      events.forEach((event) => document.removeEventListener(event, handleActivity));
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", onVisibility);
      clearInterval(interval);
      clearInterval(tick);
    };
  }, [user, handleLogout, markActivity]);

  return { showWarning, timeRemaining, extendSession };
}
