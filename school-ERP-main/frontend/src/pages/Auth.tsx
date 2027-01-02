import { useState, useEffect } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { School, Eye, EyeOff, LogIn, Loader2, UserPlus, ArrowLeft } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import PageMeta from "@/components/SEO/PageMeta";
import { fetchDashboardStats } from "@/hooks/useDashboardStats";
import { fetchSchoolInfoData } from "@/hooks/useSchoolInfo";
import { fetchAcademicYearsData } from "@/hooks/useAcademicYears";
import { fetchAcademicPeriodsData } from "@/hooks/useAcademicPeriods";
import { preloadLearnerDashboard } from "@/utils/learnerPreload";
import { SCHOOL_NAME, SCHOOL_LOGO } from "@/constants/school";
import { useLanguage } from "@/contexts/LanguageContext";
import { LanguageSelector } from "@/components/LanguageSelector";

export default function Auth() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const { user, loading, login, validateCredentials } = useAuth();
  const { schoolInfo } = usePublicSchoolInfo();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [isForgotPassword, setIsForgotPassword] = useState(false);
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [signupEnabled, setSignupEnabled] = useState(true);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [sentOtp, setSentOtp] = useState("");
  const [userType, setUserType] = useState<"learner" | "teacher">("learner");
  const [otpVerified, setOtpVerified] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [verifiedUserId, setVerifiedUserId] = useState("");
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [twoFactorEnabled, setTwoFactorEnabled] = useState(false);
  const schoolLogo = schoolInfo?.logo_url || SCHOOL_LOGO;

  const getLearnerLandingRoute = () => {
    return "/learner-portal";
  };

  const navigateByRole = (role: string | null | undefined) => {
    if (role === "learner") {
      navigate(getLearnerLandingRoute(), { replace: true });
      return;
    }
    if (role === "teacher") {
      navigate("/teacher-portal", { replace: true });
      return;
    }
    if (role === "finance") {
      navigate("/finance-dashboard", { replace: true });
      return;
    }
    navigate("/dashboard", { replace: true });
  };
  
  useEffect(() => {
    const fetchTwoFactorStatus = async () => {
      try {
        const { data, error } = await (supabase as any).rpc("get_two_factor_status");
        if (!error) setTwoFactorEnabled(Boolean(data));
      } catch (e) {
        console.error("Failed to fetch 2FA status", e);
      }
    };
    fetchTwoFactorStatus();
  }, []);

  useEffect(() => {
    const fetchSignupSetting = async () => {
      const { data } = await supabase
        .from("system_settings")
        .select("setting_value")
        .eq("setting_key", "signup_enabled")
        .maybeSingle();
      const value = typeof data?.setting_value === "string"
        ? JSON.parse(data.setting_value)
        : data?.setting_value;
      setSignupEnabled(value?.enabled !== false);
    };
    fetchSignupSetting().catch(() => setSignupEnabled(true));
  }, []);

  useEffect(() => {
    const rememberedUsername = localStorage.getItem("remembered_username");
    if (rememberedUsername) {
      setUsername(rememberedUsername);
      setRememberMe(true);
    }
  }, []);

  useEffect(() => {
    if (user && !loading && !isPrefetching) {
      // Check if user is activated and redirect based on role
      if (user.role === "learner") {
        navigate(getLearnerLandingRoute(), { replace: true });
      } else if (user.role === "teacher") {
        navigate("/teacher-portal", { replace: true });
      } else if (user.role === "finance") {
        navigate("/finance-dashboard", { replace: true });
      } else if (user.role === "admin") {
        navigate("/dashboard", { replace: true });
      } else {
        navigate("/dashboard", { replace: true });
      }
    }
  }, [user, loading, navigate, isPrefetching]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading || isSubmitting) return;
    setIsSubmitting(true);
    
    if (rememberMe) {
      localStorage.setItem("remembered_username", username);
    } else {
      localStorage.removeItem("remembered_username");
    }
    
    // Check if 2FA is enabled
    if (twoFactorEnabled) {
      // First validate credentials WITHOUT completing login
      const result = await validateCredentials(username, password);
      
      if (result?.success) {
        // Automatically send OTP to user's associated phone
        try {
          const response = await supabase.functions.invoke("send-otp-sms", {
            body: { username, mode: "2fa_login" }
          });
          
          if (response.error) throw response.error;
          
              if (response.data?.success) {
            // Navigate to OTP verification page
            navigate("/otp-verification", {
              replace: true,
              state: {
                username,
                password,
                role: result.role,
                userType: result.userType,
                otp: response.data.otp,
                expiresAt: response.data.expiresAt,
                maskedPhone: response.data.phone || "",
                maskedEmail: response.data.email || "",
                deliveryMethod: response.data.deliveryMethod || "sms",
                isGoogleAuth: false
              }
            });
              } else if (response.data?.no_phone) {
                // No phone number - proceed with login without 2FA
                toast({ 
                  title: translatePage("2FA Skipped"),
                  description: translatePage("No phone number on file. Please add one in settings for 2FA."),
                });
                await login(username, password, true);
              } else if (response.data?.otpFailed) {
            // OTP failed to send - BLOCK LOGIN
            toast({ 
              title: translatePage("Login Blocked"),
              description: response.data.message || "Failed to send verification code. Unable to verify your identity.",
              variant: "destructive" 
            });
          } else {
            throw new Error(response.data?.message || "Failed to send OTP");
          }
        } catch (error: any) {
          // Check if error is about no phone number
          if (error.message?.includes("No phone number")) {
            toast({ 
              title: translatePage("2FA Skipped"),
              description: translatePage("No phone number on file. Please add one in settings for 2FA."),
            });
            await login(username, password, true);
          } else {
            // OTP failed - Block login
            toast({ title: translatePage("Login Blocked"), description: error.message || "Failed to send verification code. Please try again later.", variant: "destructive" });
          }
        }
        setIsSubmitting(false);
        return;
      }
      setIsSubmitting(false);
      return;
    } else {
      // Normal login without 2FA - show prefetching state first for admin
      setIsPrefetching(true);
      const result = await login(username, password, true);
      
      if (result?.success) {
        if (result.role === "learner") {
          // Preload learner portal data so the dashboard opens with content ready
          await preloadLearnerDashboard();
          setIsPrefetching(false);
        } else if (result.role === "teacher") {
          setIsPrefetching(false);
        } else if (result.role === "admin" || result.role === "finance") {
          // Prefetch every query the dashboard renders before navigating
          try {
            await Promise.all([
              queryClient.fetchQuery({
                queryKey: ['dashboardStats', undefined, undefined],
                queryFn: () => fetchDashboardStats(),
                staleTime: 5 * 60 * 1000,
              }),
              queryClient.fetchQuery({
                queryKey: ['schoolInfo'],
                queryFn: fetchSchoolInfoData,
                staleTime: 10 * 60 * 1000,
              }),
              queryClient.fetchQuery({
                queryKey: ['academicYears'],
                queryFn: fetchAcademicYearsData,
                staleTime: 10 * 60 * 1000,
              }),
              queryClient.fetchQuery({
                queryKey: ['academicPeriods'],
                queryFn: fetchAcademicPeriodsData,
                staleTime: 10 * 60 * 1000,
              }),
            ]);
          } catch (error) {
            console.error("Prefetch error:", error);
          }
          setIsPrefetching(false);
        } else {
          setIsPrefetching(false);
        }
      } else {
        setIsPrefetching(false);
      }
    }
    
    setIsSubmitting(false);
  };

  const handleForgotPassword = () => {
    setIsForgotPassword(true);
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast({ title: translatePage("Password too short"), description: translatePage("Use at least 8 characters."), variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: username.trim().toLowerCase(),
        password,
        options: { data: { full_name: fullName.trim() } },
      });
      if (error) throw error;
      toast({
        title: data?.isFirstUser ? "Account created" : "Account pending approval",
        description: data?.isFirstUser
          ? "Your administrator account is ready. You can now sign in."
          : "Your account was created and is waiting for administrator approval before you can sign in.",
      });
      setIsSigningUp(false);
      setPassword("");
    } catch (error: any) {
      toast({ title: translatePage("Sign up failed"), description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSendOtp = async () => {
    if (!username || !phone) {
      toast({ title: translatePage("Error"), description: translatePage("Please enter your username and phone number"), variant: "destructive" });
      return;
    }
    setIsSubmitting(true);
    try {
      const formattedPhone = phone.startsWith("0") ? `254${phone.substring(1)}` : phone;
      const response = await supabase.functions.invoke("send-otp-sms", {
        body: { phone: formattedPhone, username, userType }
      });
      if (response.error) throw response.error;
      if (response.data?.success) {
        setSentOtp(response.data.otp);
        setVerifiedUserId(response.data.userId);
        setOtpSent(true);
        toast({ title: translatePage("OTP Sent"), description: `OTP sent to phone ending in ...${response.data.phone}` });
      } else {
        throw new Error(response.data?.message || "Failed to send OTP");
      }
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (otp === sentOtp) {
      setOtpVerified(true);
      toast({ title: translatePage("Success"), description: translatePage("OTP verified! Please set your new password.") });
    } else {
      toast({ title: translatePage("Error"), description: translatePage("Invalid OTP. Please try again."), variant: "destructive" });
    }
  };

  const handleResetPassword = async () => {
    if (!newPassword || !confirmNewPassword) {
      toast({ title: translatePage("Error"), description: translatePage("Please enter and confirm your new password"), variant: "destructive" });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast({ title: translatePage("Error"), description: translatePage("Passwords do not match"), variant: "destructive" });
      return;
    }
    if (newPassword.length < 6) {
      toast({ title: translatePage("Error"), description: translatePage("Password must be at least 6 characters"), variant: "destructive" });
      return;
    }
    
    setIsSubmitting(true);
    try {
      // Update password based on user type
      if (userType === "learner") {
        const { error } = await supabase
          .from("learners")
          .update({ birth_certificate_number: newPassword })
          .eq("id", verifiedUserId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("teachers")
          .update({ id_number: newPassword })
          .eq("id", verifiedUserId);
        if (error) throw error;
      }
      
      toast({ title: translatePage("Password Reset"), description: translatePage("Your password has been updated. You can now login.") });
      // Reset all states
      setIsForgotPassword(false);
      setOtpSent(false);
      setOtpVerified(false);
      setOtp("");
      setSentOtp("");
      setNewPassword("");
      setConfirmNewPassword("");
      setPhone("");
    } catch (error: any) {
      toast({ title: translatePage("Error"), description: error.message, variant: "destructive" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center bg-background p-4 md:p-6">
      <div className="absolute right-4 top-4 z-50 sm:right-6 sm:top-6">
        <LanguageSelector />
      </div>
      <PageMeta
        title={`School Portal - ${SCHOOL_NAME}`}
        description={`Sign in to access your student, teacher, or admin portal at ${SCHOOL_NAME}.`}
        canonical="https://samge.sc.ke/auth"
        keywords="school login, student portal, teacher portal, school management"
      />
      <div className="w-full max-w-5xl pt-2 sm:pt-0">
        <div className="relative overflow-hidden bg-card">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-2">
          {/* Desktop Left Panel */}
          <div className="hidden lg:flex relative p-12 items-center justify-center bg-sidebar text-sidebar-foreground">
            <div className="relative text-center max-w-sm">
              <div className="flex justify-center mb-6">
                <div className="h-[156px] w-[120px] overflow-hidden rounded-lg bg-white">
                  <img
                    src={schoolLogo}
                    alt={translatePage("School Logo")}
                    className="h-full w-full object-contain p-1"
                  />
                </div>
              </div>
              <p className="text-xl font-bold tracking-tight leading-tight">{translatePage("Modern Arab Generation")}</p>
              <p className="text-base font-semibold uppercase tracking-wide">{translatePage("INTERNATIONAL SCHOOL")}</p>
              <p className="text-base leading-relaxed" dir="rtl" lang="ar">مدارس الجيل العربي الحديث</p>
              <div className="mx-auto mt-5 h-px w-20 bg-sidebar-foreground/30" />
              <p className="mt-3 text-sm opacity-70">

                {translatePage("Official School Portal")}
              </p>
            </div>
          </div>

          {/* Right Panel / Form */}
          <div
            className="relative px-4 pt-3 pb-6 sm:px-6 sm:pt-5 sm:pb-8 lg:p-12 bg-background flex flex-col justify-center"
          >
            <div className="w-full max-w-md mx-auto pt-0 sm:pt-0">
            {/* Mobile Header */}
            <div className="mb-5 flex flex-col items-center justify-center gap-2 text-center lg:hidden">
              <div className="flex shrink-0">
                <div className="h-20 w-20 shrink-0 overflow-hidden rounded-t-none rounded-b-[2rem] bg-primary/5 sm:h-24 sm:w-24">
                  <img
                    src={schoolLogo}
                    alt={translatePage("School Logo")}
                    className="h-full w-full object-contain p-0"
                  />
                </div>
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="break-words text-sm font-bold leading-tight text-foreground sm:text-base">

                  {translatePage("Modern Arab Generation")}
                </p>
                <p className="break-words text-xs font-semibold tracking-wide text-foreground sm:text-sm">

                  {translatePage("INTERNATIONAL SCHOOL")}
                </p>
                <p className="break-words text-sm leading-tight text-foreground" dir="rtl" lang="ar">
                  مدارس الجيل العربي الحديث
                </p>
                <p className="pt-1 text-xs text-muted-foreground">

                  {translatePage("Official School Portal")}
                </p>
              </div>
            </div>

            {/* Desktop form heading */}
            <div className="hidden lg:block mb-6">
              <h2 className="text-2xl font-semibold text-foreground">
                {isForgotPassword ? "Reset Password" : isSigningUp ? "Create your account" : "Welcome back"}
              </h2>
              {!isForgotPassword && !isSigningUp && (
                <p className="mt-1 text-base text-muted-foreground">

                  {translatePage("Enter valid credentials to log in.")}
                </p>
              )}
            </div>


            {/* Auth Form */}
        {isForgotPassword ? (
            // Forgot Password OTP Form
            <div className="space-y-4">
              <div className="text-center mb-2">
                <h2 className="text-lg font-semibold">{translatePage("Reset Password")}</h2>
                <p className="text-xs text-muted-foreground">
                  {otpSent ? "Enter the OTP sent to your phone" : "Enter your details to receive an OTP"}
                </p>
              </div>
              
              {!otpSent ? (
                <>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium text-foreground">{translatePage("I am a")}</Label>
                    <div className="flex gap-2">
                      <Button
                        type="button"
                        variant={userType === "learner" ? "default" : "outline"}
                        size="sm"
                        className="flex-1 text-xs"
                        onClick={() => setUserType("learner")}
                      >

                        {translatePage("Learner")}
                      </Button>
                      <Button
                        type="button"
                        variant={userType === "teacher" ? "default" : "outline"}
                        size="sm"
                        className="flex-1 text-xs"
                        onClick={() => setUserType("teacher")}
                      >

                        {translatePage("Teacher")}
                      </Button>
                    </div>
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="forgot-username" className="text-sm font-medium text-foreground">
                      {userType === "learner" ? "Admission Number" : "TSC Number"}
                    </Label>
                    <Input
                      id="forgot-username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="h-11 rounded-sm border-border/60 text-base"
                      placeholder={userType === "learner" ? "Enter admission number" : "Enter TSC number"}
                    />
                  </div>
                  
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-sm font-medium text-foreground">{translatePage("Phone Number")}</Label>
                    <Input
                      id="phone"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="h-11 rounded-lg border-border/60 text-base"
                      placeholder={translatePage("e.g., 0712345678")}
                    />
                    <p className="text-xs text-muted-foreground">
                      {userType === "learner" ? "Parent's phone number" : "Your registered phone number"}
                    </p>
                  </div>
                  
                  <Button
                    type="button"
                    className="w-full h-10 rounded-lg text-base font-semibold"
                    onClick={handleSendOtp}
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{translatePage("Sending OTP...")}</>
                    ) : (
                      "Send OTP"
                    )}
                  </Button>
                </>
              ) : (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="otp" className="text-sm font-medium text-foreground">{translatePage("Enter OTP")}</Label>
                    <Input
                      id="otp"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      className="h-11 rounded-lg border-border/60 text-base text-center tracking-widest"
                      placeholder={translatePage("Enter 6-digit OTP")}
                      maxLength={6}
                    />
                  </div>
                  
                  <Button
                    type="button"
                    className="w-full h-10 rounded-lg text-base font-semibold"
                    onClick={handleVerifyOtp}
                    disabled={isSubmitting}
                  >

                    {translatePage("Verify OTP")}
                  </Button>
                  
                  <button
                    type="button"
                    onClick={() => { setOtpSent(false); setOtp(""); }}
                    className="w-full text-sm text-muted-foreground hover:text-foreground"
                  >

                    {translatePage("Resend OTP")}
                  </button>
                </>
              )}
              
              <button
                type="button"
                onClick={() => { setIsForgotPassword(false); setOtpSent(false); setOtp(""); setPhone(""); }}
                className="w-full text-sm text-primary hover:text-primary/80 font-medium flex items-center justify-center gap-1"
              >
                <ArrowLeft className="h-3 w-3" />

                {translatePage("Back to Sign In")}
              </button>
            </div>
          ) : isSigningUp ? (
            <form onSubmit={handleSignup} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="signup-name" className="text-sm font-medium text-foreground">{translatePage("Full name")}</Label>
                <Input id="signup-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" className="h-11 rounded-none border border-border bg-background text-foreground caret-foreground text-base" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="signup-email" className="text-sm font-medium text-foreground">{translatePage("Email")}</Label>
                <Input id="signup-email" type="email" value={username} onChange={(e) => setUsername(e.target.value)} required autoComplete="email" className="h-11 rounded-none border border-border bg-background text-foreground caret-foreground text-base" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="signup-password" className="text-sm font-medium text-foreground">{translatePage("Password")}</Label>
                <Input id="signup-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} autoComplete="new-password" className="h-11 rounded-none border border-border bg-background text-foreground caret-foreground text-base" />
              </div>
              <Button type="submit" className="w-full h-11 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 text-base font-semibold" disabled={isSubmitting}>
                {isSubmitting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{translatePage("Creating account...")}</> : <><UserPlus className="mr-2 h-4 w-4" />{translatePage("Create account")}</>}
              </Button>
              <button type="button" onClick={() => setIsSigningUp(false)} className="w-full text-sm text-primary hover:text-primary/80 font-medium flex items-center justify-center gap-1">
                <ArrowLeft className="h-3 w-3" />  {translatePage("Back to Sign In")}
              </button>
            </form>
          ) : (
            // Sign In Form
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="username" className="text-sm font-medium text-foreground">{translatePage("Username")}</Label>
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  autoComplete="username"
                  className="h-11 rounded-none border border-border bg-background text-foreground caret-foreground text-base"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-sm font-medium text-foreground">{translatePage("Password")}</Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    autoComplete="off"
                    className="h-11 rounded-none border border-border bg-background text-foreground caret-foreground pr-10 text-base"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center space-x-1.5">
                  <Checkbox
                    id="remember"
                    checked={rememberMe}
                    onCheckedChange={(checked) => setRememberMe(checked as boolean)}
                    className="rounded h-3.5 w-3.5"
                  />
                  <Label htmlFor="remember" className="text-xs font-normal text-muted-foreground cursor-pointer">

                    {translatePage("Remember me")}
                  </Label>
                </div>
                <Link
                  to="/forgot-password"
                  className="text-sm text-primary hover:text-primary/80 font-medium"
                >

                  {translatePage("Forgot password?")}
                </Link>
              </div>

              <Button type="submit" className="w-full h-11 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 text-base font-semibold mt-2" disabled={isSubmitting || isPrefetching || loading}>
                {loading && !isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-label={translatePage("Loading")} />
                ) : isPrefetching ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-label={translatePage("Loading")} />
                ) : isSubmitting ? (
                  <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{translatePage("Signing in...")}</>
                ) : (
                  <><LogIn className="mr-2 h-4 w-4" />{translatePage("Sign In")}</>
                )}
              </Button>
              {signupEnabled && (
                <button type="button" onClick={() => setIsSigningUp(true)} className="w-full text-sm text-primary hover:text-primary/80 font-medium flex items-center justify-center gap-1">
                  <UserPlus className="h-4 w-4" />  {translatePage("Create an account")}
                </button>
              )}
            </form>
          )}
            <p className="text-center text-xs text-muted-foreground mt-3">

              {translatePage("Need help? Contact your school administrator")}
            </p>
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  );
}
