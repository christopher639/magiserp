import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { azureApi } from "@/integrations/azure/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { School, Loader2, ArrowLeft, KeyRound, Mail, Phone, Shield } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export default function ForgotPassword() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const { schoolInfo, loading: schoolLoading } = usePublicSchoolInfo();
  const { toast } = useToast();
  
  const [identifier, setIdentifier] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!identifier.trim()) {
      toast({ 
        title: translatePage("Error"),
        description: translatePage("Please enter your identifier"),
        variant: "destructive" 
      });
      return;
    }
    
    setIsSubmitting(true);
    
    try {
      const response = await azureApi.functions.invoke("send-otp-sms", {
        body: { 
          username: identifier.trim(), 
          mode: "forgot_password" 
        }
      });

      // Handle "user not found" - edge function returns 404 which surfaces as response.error
      const notFound =
        (response.error && /not found/i.test(String(response.error?.message || ""))) ||
        (response.data && response.data.success === false && !response.data.no_phone && !response.data.otpFailed);

      if (notFound) {
        const { toast: sonnerToast } = await import("sonner");
        sonnerToast.success("Email or phone number not found", {
          description: "We couldn't find an account with those details. Please check and try again.",
          style: { background: "hsl(142 76% 36%)", color: "white", border: "none" },
        });
        return;
      }
      
      if (response.error) throw response.error;
      
      if (response.data?.success) {
        navigate("/reset-password", {
          state: {
            identifier: identifier.trim(),
            userId: response.data.userId,
            userType: response.data.userType,
            challengeId: response.data.challengeId,
            expiresAt: response.data.expiresAt,
            maskedPhone: response.data.phone || "",
            maskedEmail: response.data.email || "",
            deliveryMethod: response.data.deliveryMethod || "sms",
            deliveryMethods: response.data.deliveryMethods || []
          }
        });
        
        toast({ 
          title: translatePage("OTP Sent"),
          description: response.data.message || "Verification code sent successfully" 
        });
      } else if (response.data?.no_phone) {
        toast({ 
          title: translatePage("Cannot Reset Password"),
          description: translatePage("No phone number or email associated with this account. Please contact the administrator."),
          variant: "destructive" 
        });
      } else {
        const { toast: sonnerToast } = await import("sonner");
        sonnerToast.success("Email or phone number not found", {
          description: "We couldn't find an account with those details. Please check and try again.",
          style: { background: "hsl(142 76% 36%)", color: "white", border: "none" },
        });
      }
    } catch (error: any) {
      console.error("Forgot password error:", error);
      toast({ 
        title: translatePage("Error"),
        description: translatePage("Unable to process your request. Please try again."),
        variant: "destructive" 
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  if (schoolLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">{translatePage("Loading...")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <div className="w-full max-w-md">
        {/* Logo and Header */}
        <div className="text-center mb-6">
          <div className="flex justify-center mb-3">
            {schoolInfo?.logo_url ? (
              <img 
                src={schoolInfo.logo_url} 
                alt={translatePage("School Logo")}
                className="mx-auto h-auto w-[200px] object-contain"
              />
            ) : (
              <div className="h-16 w-16 rounded-full flex items-center justify-center">
                <School className="h-8 w-8 text-primary" />
              </div>
            )}
          </div>
          <h1 className="text-2xl font-bold text-foreground mb-1">
            {schoolInfo?.school_name || "School Portal"}
          </h1>
        </div>

        <Card className="border-border/50">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-3">
              <KeyRound className="h-6 w-6 text-primary" />
            </div>
            <CardTitle className="text-xl">{translatePage("Forgot Password?")}</CardTitle>
            <CardDescription className="text-sm">

              {translatePage("Enter your identifier to receive a verification code")}
            </CardDescription>
          </CardHeader>
          
          <CardContent className="space-y-4">
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="identifier" className="text-sm font-medium">

                  {translatePage("Email or Phone Number")}
                </Label>
                <Input
                  id="identifier"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-11 rounded-lg"
                  placeholder={translatePage("enter email or phone number")}
                  disabled={isSubmitting}
                />
              </div>

              <Button
                type="submit"
                className="w-full h-11 rounded-lg font-semibold"
                disabled={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />

                    {translatePage("Processing...")}
                  </>
                ) : (
                  <>
                    <Shield className="mr-2 h-4 w-4" />

                    {translatePage("Send Verification Code")}
                  </>
                )}
              </Button>
            </form>

            {/* Delivery Info */}
            <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-1">
                <Phone className="h-3.5 w-3.5" />
                <span>{translatePage("SMS")}</span>
              </div>
              <div className="flex items-center gap-1">
                <Mail className="h-3.5 w-3.5" />
                <span>{translatePage("Email")}</span>
              </div>
            </div>
            
            <div className="text-center pt-2">
              <Link 
                to="/auth" 
                className="inline-flex items-center text-sm text-primary hover:underline"
              >
                <ArrowLeft className="mr-1.5 h-4 w-4" />

                {translatePage("Back to Sign In")}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
