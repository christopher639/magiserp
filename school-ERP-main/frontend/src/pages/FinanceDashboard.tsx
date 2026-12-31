import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Bus, FileText, LayoutDashboard, LogOut, Menu, Percent, Receipt, Settings, User, Users, Wallet, WalletCards } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { SCHOOL_NAME } from "@/constants/school";
import { azureApi } from "@/integrations/azure/client";
import FeeManagement from "@/pages/FeeManagement";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { useUIStyles } from "@/hooks/useUIStyles";
import { useLanguage } from "@/contexts/LanguageContext";

const financeNavigation = [
  { id: "overview", label: "Analytics", icon: LayoutDashboard },
  { id: "invoices", label: "Invoices", icon: Receipt },
  { id: "statement", label: "Statement", icon: FileText },
  { id: "learner", label: "Learner Account", icon: Users },
  { id: "structures", label: "Fee Structures", icon: Settings },
  { id: "discounts", label: "Discounts", icon: Percent },
  { id: "other", label: "Other Payments", icon: Wallet },
  { id: "transport", label: "Routes", icon: Bus },
];

const financeBottomNavigation = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "invoices", label: "Invoices", icon: Receipt },
  { id: "statement", label: "Statement", icon: FileText },
  { id: "learner", label: "Fees Account", icon: Users },
];

function FinanceSidebar({
  activeSection,
  onSectionChange,
}: {
  activeSection: string;
  onSectionChange: (section: string) => void;
}) {
  const { t: translatePage } = useLanguage();
  const { isMobile, setOpen, setOpenMobile } = useSidebar();
  const { getSidebarClass, getSidebarStyle, getSidebarTextType, isGradientSidebar } = useUIStyles();
  const isGradient = isGradientSidebar();
  const useLightText = isGradient && getSidebarTextType() !== "dark";

  useEffect(() => {
    if (!isMobile) setOpen(true);
  }, [isMobile, setOpen]);

  const handleSectionSelect = (section: string) => {
    onSectionChange(section);
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="offcanvas" className={cn("relative overflow-hidden border-r", getSidebarClass())} style={getSidebarStyle()}>
      <div className="pointer-events-none absolute inset-0 opacity-10">
        <div className="absolute -left-10 -top-10 h-20 w-20 rounded-full bg-white" />
        <div className="absolute -bottom-12 -right-12 h-32 w-32 rounded-full bg-white" />
        <div className="absolute right-0 top-1/3 h-16 w-16 translate-x-1/2 rounded-full bg-white" />
      </div>
      <SidebarContent className="relative z-10">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {financeNavigation.map((item) => {
                const active = activeSection === item.id;
                return (
                  <SidebarMenuItem key={item.id} className="border-b border-border/40">
                    <SidebarMenuButton
                      isActive={active}
                      tooltip={item.label}
                      onClick={() => handleSectionSelect(item.id)}
                      className={cn(
                        "cursor-pointer",
                        useLightText && "text-white/90 hover:bg-white/10 hover:text-white",
                        !useLightText && isGradient && "text-slate-900/90 hover:bg-black/10 hover:text-slate-900",
                        active && (useLightText ? "bg-white/20 text-white hover:bg-white/25 hover:text-white" : isGradient ? "bg-black/20 text-slate-900 hover:bg-black/25 hover:text-slate-900" : "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground"),
                      )}
                    >
                      <item.icon className="h-5 w-5" />
                      <span>{item.label}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
    </Sidebar>
  );
}

export function FinanceBottomNavigation({
  activeSection,
  onSectionChange,
}: {
  activeSection: string;
  onSectionChange: (section: string) => void;
}) {
  const { t: translatePage } = useLanguage();
  const location = useLocation();

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80 lg:hidden safe-area-inset-bottom">
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
        {financeBottomNavigation.map((item) => {
          const Icon = item.icon;
          const active = item.id === "profile" ? location.pathname === "/profile" : activeSection === item.id;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSectionChange(item.id)}
              aria-label={item.label}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1 text-[10px] font-medium leading-tight transition-all",
                active
                  ? "bg-primary/10 text-primary shadow-sm"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Icon className={cn("h-4 w-4", active && "scale-105")} />
              <span className="max-w-full truncate">{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

export default function FinanceDashboard() {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, logout } = useAuth();
  const { schoolInfo } = useSchoolInfo();
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const name = user?.data?.user_metadata?.full_name || user?.data?.email?.split("@")[0] || "Finance Officer";
  const initials = name.split(" ").map((part: string) => part[0]).slice(0, 2).join("").toUpperCase();

  useEffect(() => {
    let active = true;

    const loadAvatar = async () => {
      if (!user?.id) {
        setAvatarUrl(null);
        return;
      }

      const { data } = await azureApi
        .from("profiles")
        .select("avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (active) setAvatarUrl(data?.avatar_url || null);
    };

    loadAvatar();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const handleLogout = async () => {
    await logout();
    navigate("/auth", { replace: true });
  };

  const activeSection = searchParams.get("section") || "overview";
  const selectSection = (section: string) => {
    if (section === "profile") {
      navigate("/profile");
      return;
    }

    navigate(section === "overview" ? "/finance-dashboard" : `/finance-dashboard?section=${section}`);
  };

  return (
    <SidebarProvider>
      <div className="flex h-screen w-full flex-col overflow-hidden bg-muted/30">
        <header className="sticky top-0 z-40 flex h-14 shrink-0 items-center gap-3 border-b bg-background/95 px-3 sm:px-4 md:h-16 md:px-6">
          <SidebarTrigger className="lg:hidden" aria-label={translatePage("Open navigation")}>
                <Menu className="h-5 w-5" />
          </SidebarTrigger>
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center sm:h-10 sm:w-10">
              <img src={schoolLogo} alt={translatePage("School Logo")} className="h-full w-full object-contain p-1" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-xs font-semibold sm:text-sm">{SCHOOL_NAME}</h1>
              <p className="hidden text-xs text-muted-foreground sm:block">{translatePage("Finance dashboard")}</p>
            </div>
          </div>
          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="max-w-40 truncate text-sm font-medium">{name}</p>
              <p className="text-xs text-muted-foreground">{translatePage("Finance officer")}</p>
            </div>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-9 w-9 rounded-full p-0 hover:bg-transparent sm:h-10 sm:w-10">
                  <Avatar className="h-9 w-9 cursor-pointer sm:h-10 sm:w-10">
                    <AvatarImage src={avatarUrl || ""} alt={name} />
                    <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">{initials || "FO"}</AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => navigate("/profile")} className="cursor-pointer">
                  <User className="mr-2 h-4 w-4" />

                  {translatePage("Profile")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => navigate("/finance-dashboard?section=overview")} className="cursor-pointer">
                  <LayoutDashboard className="mr-2 h-4 w-4" />

                  {translatePage("Overview")}
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />

                  {translatePage("Logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <FinanceSidebar activeSection={activeSection} onSectionChange={selectSection} />
          <main className="min-w-0 flex-1 overflow-auto px-3 py-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] sm:px-4 md:px-5 md:py-4 lg:px-6 lg:pb-6 xl:px-8">
            <div className="relative z-10 mx-auto w-full max-w-[1600px]">
              <FeeManagement embedded hideNavigation />
            </div>
          </main>
        </div>

        <FinanceBottomNavigation activeSection={activeSection} onSectionChange={selectSection} />
      </div>
    </SidebarProvider>
  );
}
