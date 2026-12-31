import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { Home, BookOpen, User, Settings, LogOut, GraduationCap, PanelLeft, PanelLeftClose, Menu, Calendar, TrendingUp, Users, MessageCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { PortalFooter } from "@/components/PortalFooter";
import { LanguageSelector } from "@/components/LanguageSelector";
import { SCHOOL_NAME, SCHOOL_LOGO } from "@/constants/school";
import { useUIStyles } from "@/hooks/useUIStyles";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { useParentTeacherMessageNotifications } from "@/hooks/useParentTeacherMessageNotifications";
import { useLanguage } from "@/contexts/LanguageContext";

const navItems = [
  { path: "/teacher-portal", icon: Home, label: "Home" },
  { path: "/teacher-portal/my-class", icon: Users, label: "My Class" },
  { path: "/teacher-portal/marks", icon: BookOpen, label: "Results Uploads" },
  { path: "/teacher-portal/messages", icon: MessageCircle, label: "Messages" },
  { path: "/teacher-portal/timetable", icon: Calendar, label: "Timetable" },
  { path: "/teacher-portal/profile", icon: User, label: "Profile" },
  { path: "/teacher-portal/settings", icon: Settings, label: "Settings" },
];

function TeacherSidebar({ schoolInfo }: { schoolInfo: any }) {
  const { language, t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const { state, setOpenMobile, isMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const { getSidebarClass, getSidebarStyle, getSidebarTextType, isGradientSidebar } = useUIStyles();
  const isGradient = isGradientSidebar();
  const sidebarTextType = getSidebarTextType();
  // Use light text for dark backgrounds, dark text for light backgrounds
  const useLightText = isGradient && sidebarTextType !== 'dark';

  const isActive = (path: string) => {
    return location.pathname === path;
  };

  const handleNavigate = (path: string) => {
    navigate(path);
    // Close mobile sidebar after navigation
    setOpenMobile(false);
  };

  return (
    <Sidebar
      side={language === "ar" ? "right" : "left"}
      collapsible="icon"
      className={cn("relative overflow-hidden", getSidebarClass(), language === "ar" ? "border-l" : "border-r")}
      style={getSidebarStyle()}
    >


      
      {!isMobile && (
        <div className="flex h-10 items-center justify-end px-3 relative z-10">
          <SidebarTrigger className={cn(
            "hidden lg:flex", 
            useLightText ? "text-white hover:bg-white/10" : isGradient ? "text-slate-900 hover:bg-black/10" : ""
          )}>
            {collapsed ? <PanelLeft className="h-5 w-5" /> : <PanelLeftClose className="h-5 w-5" />}
          </SidebarTrigger>
        </div>
      )}

      <SidebarContent className="flex flex-col relative z-10">
        <SidebarGroup className="flex-1">
          <SidebarGroupContent>
            <SidebarMenu>
              {navItems.map((item) => (
                <SidebarMenuItem key={item.path} className="border-b border-border/40">
                  <TooltipProvider>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <SidebarMenuButton
                          isActive={isActive(item.path)}
                          className={cn(
                            "cursor-pointer",
                            useLightText && "text-white/90 hover:text-white hover:bg-white/10",
                            !useLightText && isGradient && "text-slate-900/90 hover:text-slate-900 hover:bg-black/10",
                            isActive(item.path) && (useLightText 
                              ? "bg-white/20 text-white font-medium" 
                              : isGradient 
                                ? "bg-black/20 text-slate-900 font-medium"
                                : "bg-primary text-primary-foreground")
                          )}
                          onClick={() => handleNavigate(item.path)}
                        >
                          <item.icon className="h-5 w-5" />
                          <span>{t(item.label)}</span>
                        </SidebarMenuButton>
                      </TooltipTrigger>
                      {collapsed && (
                        <TooltipContent side={language === "ar" ? "left" : "right"}>
                          {t(item.label)}
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </TooltipProvider>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

      </SidebarContent>
    </Sidebar>
  );
}

export function TeacherPortalLayout() {
  const { t } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { schoolInfo } = usePublicSchoolInfo();
  const { user, loading: authLoading, logout } = useAuth();
  const [teacher, setTeacher] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!authLoading) {
      if (!user || user.role !== "teacher") {
        navigate("/auth", { replace: true });
        return;
      }
      fetchTeacherData();
    }
  }, [user, authLoading, navigate]);

  const fetchTeacherData = async () => {
    try {
      if (!user) return;
      
      if (user.role === "teacher" && user.data) {
        setTeacher(user.data);
        setLoading(false);
        return;
      }

      const { data: teacherData, error } = await azureApi
        .from("teachers")
        .select("*")
        .eq("id", user.id)
        .single();

      if (error) throw error;
      setTeacher(teacherData);
    } catch (error: any) {
      toast({
        title: t("Error"),
        description: t("Failed to load teacher data"),
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error: any) {
      console.error("Teacher logout failed:", error);
    } finally {
      navigate("/auth", { replace: true });
    }
  };

  const isActive = (path: string) => location.pathname === path;

  const { unreadCount: teacherMessageCount } = useParentTeacherMessageNotifications({
    role: "teacher",
    userId: teacher?.id,
  });

  const schoolLogo = schoolInfo?.logo_url || SCHOOL_LOGO;

  if (loading || authLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  const teacherInitials = teacher 
    ? `${teacher.first_name?.[0] || ''}${teacher.last_name?.[0] || ''}`.toUpperCase()
    : 'T';

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full overflow-x-hidden bg-background">
        {/* Sidebar - Hidden on mobile, visible as drawer on mobile when triggered */}
        <TeacherSidebar schoolInfo={schoolInfo} />

        <div className="flex-1 flex flex-col min-h-screen min-w-0 overflow-x-hidden">
          {/* Fixed Header */}
          <header className="fixed top-0 left-0 right-0 md:left-auto z-50 w-full border-b border-border/30 bg-card/70 backdrop-blur-lg supports-[backdrop-filter]:bg-card/60">
            <div className="flex h-14 md:h-16 lg:h-20 items-center justify-between px-4 md:px-6 gap-4 w-full">
              {/* Left - Sidebar Trigger (mobile) and School Logo */}
              <div className="flex items-center gap-2 md:gap-4 min-w-0 flex-1">
                <SidebarTrigger className="md:hidden flex-shrink-0 bg-transparent p-0 hover:bg-transparent">
                  <Menu className="!h-7 !w-7" />
                </SidebarTrigger>

                <div className="h-9 w-9 md:h-10 md:w-10 lg:h-16 lg:w-16 overflow-hidden rounded-t-none rounded-b-[2rem] flex-shrink-0 bg-background/20">
                  <img
                    src={schoolLogo}
                    alt={t("School Logo")}
                    className="h-full w-full object-contain p-0"
                  />
                </div>

                <div className="min-w-0 flex-1 text-center md:text-left">
                  <h1 className="text-xs sm:text-sm md:text-base font-bold leading-tight text-foreground truncate">
                    {SCHOOL_NAME}
                  </h1>
                  <p className="hidden md:block text-xs text-muted-foreground">{t("Teacher Portal")}</p>
                </div>
              </div>

              {/* Right - Teacher Avatar Dropdown */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <LanguageSelector />
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative h-9 w-9 rounded-full"
                  onClick={() => navigate("/teacher-portal/messages")}
                  aria-label={t("Messages")}
                >
                  <MessageCircle className="h-4 w-4" />
                  {teacherMessageCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                      {teacherMessageCount > 9 ? "9+" : teacherMessageCount}
                    </span>
                  )}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-9 w-9 md:h-10 md:w-10 rounded-full p-0 hover:bg-transparent">
                      <Avatar className="h-9 w-9 md:h-10 md:w-10 cursor-pointer">
                        <AvatarImage src={teacher?.photo_url} alt={teacher?.first_name} />
                        <AvatarFallback className="bg-gradient-to-br from-primary to-primary/80 text-primary-foreground font-semibold text-xs md:text-sm">
                          {teacherInitials}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>
                      <div className="flex flex-col">
                        <span>{teacher?.first_name} {teacher?.last_name}</span>
                        <span className="text-xs text-muted-foreground font-normal">
                          {teacher?.email}
                        </span>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => navigate("/teacher-portal/profile")}>
                      <User className="mr-2 h-4 w-4" />

                      {t("Profile")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => navigate("/teacher-portal/settings")}>
                      <Settings className="mr-2 h-4 w-4" />

                      {t("Settings")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout} className="text-destructive">
                      <LogOut className="mr-2 h-4 w-4" />

                      {t("Logout")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 mb-14 md:mb-0 overflow-x-hidden overflow-y-auto pt-14 md:pt-16 lg:pt-20">
            <div className="max-w-6xl mx-auto px-2 sm:px-3 md:px-4 py-2 md:py-4">
              <Outlet context={{ teacher }} />
            </div>
            
            {/* Footer - Hidden on mobile */}
            <div className="hidden md:block">
              <PortalFooter schoolInfo={schoolInfo} />
            </div>
          </main>

          {/* Mobile Bottom Navigation */}
          <nav className="fixed bottom-0 left-0 right-0 z-50 md:hidden border-t border-border/30 bg-card/70 backdrop-blur-lg supports-[backdrop-filter]:bg-card/60 safe-area-inset-bottom">
            <div className="flex items-stretch justify-around min-h-16 px-1 py-1">
              {navItems
                .filter((item) => item.label !== "Results Uploads" && item.label !== "Settings")
                .slice(0, 5)
                .map((item) => (
                  <Button
                    key={item.path}
                    variant="ghost"
                    size="icon"
                    onClick={() => navigate(item.path)}
                    className={cn(
                      "h-14 min-w-0 flex-1 flex-col gap-0.5 rounded-md px-1 py-1 text-[11px] font-medium leading-tight transition-all",
                      isActive(item.path) 
                        ? "text-primary bg-primary/15 shadow-sm" 
                        : "text-muted-foreground hover:text-foreground hover:bg-muted/30"
                    )}
                  >
                    <item.icon className={cn("h-5 w-5 transition-transform", isActive(item.path) && "scale-110")} />
                    <span className="max-w-full truncate">{t(item.label)}</span>
                  </Button>
                ))}
            </div>
          </nav>
        </div>
      </div>
    </SidebarProvider>
  );
}
