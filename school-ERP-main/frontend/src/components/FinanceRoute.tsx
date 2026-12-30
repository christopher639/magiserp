import { Navigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";

export function FinanceRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();

  if (loading && !user) {
    return <div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
  }

  if (!user) return <Navigate to="/auth" replace />;
  if (user.role !== "finance") return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}
