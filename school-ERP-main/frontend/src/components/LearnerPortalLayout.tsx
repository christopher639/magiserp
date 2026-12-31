import { useEffect, useState } from "react";
import { Outlet, useNavigate, useLocation, useOutlet } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useAuth } from "@/contexts/AuthContext";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { LogOut, User, Settings, GraduationCap, Home, DollarSign, Search, UserCircle, Menu, PanelLeft, PanelLeftClose, Calendar, Bell, MessageCircle } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { PWAInstallPrompt } from "@/components/PWAInstallPrompt";
import { PWAInstallButton } from "@/components/PWAInstallButton";
import { useLearnerPortalCache } from "@/hooks/useLearnerCache";
import { PortalFooter } from "@/components/PortalFooter";
import { LanguageSelector } from "@/components/LanguageSelector";
import { SCHOOL_NAME, SCHOOL_LOGO } from "@/constants/school";
import { useUIStyles } from "@/hooks/useUIStyles";
import { ScrollArea } from "@/components/ui/scroll-area";


import { useParentTeacherMessageNotifications } from "@/hooks/useParentTeacherMessageNotifications";
import { useSchoolMessages } from "@/hooks/useSchoolMessages";
import { prefetchLearnerRoute } from "@/utils/learnerPortalPrefetch";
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
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useLanguage } from "@/contexts/LanguageContext";

const navigationItems = [
  { title: "Home", url: "/learner-portal", icon: Home },
  { title: "Finance", url: "/learner-portal/fees", icon: DollarSign },
  { title: "Messages", url: "/learner-portal/messages", icon: MessageCircle },
  { title: "Calendar", url: "/learner-portal/calendar", icon: Calendar },
  { title: "Settings", url: "/learner-portal/settings", icon: Settings },
  { title: "Profile", url: "/learner-portal/profile", icon: UserCircle },
];

function LearnerSidebar({ onNavigate, pendingUrl, schoolInfo }: { onNavigate: (url: string) => void; pendingUrl: string | null; schoolInfo: any }) {
  const { language, t } = useLanguage();
  const location = useLocation();
  const { state, setOpenMobile } = useSidebar();
  const { getSidebarClass, getSidebarStyle } = useUIStyles();
  const collapsed = state === "collapsed";


  const isActive = (path: string) => {
    if (path === "/learner-portal") {
      return location.pathname === path;
    }
    return location.pathname.startsWith(path);
  };

  const handleNavigate = (url: string) => {
    onNavigate(url);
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

      <SidebarContent className="flex flex-col relative z-10 h-full overflow-hidden">
        <ScrollArea className="flex-1 scrollbar-visible" alwaysVisible>
          <SidebarGroup className="p-2">
            <SidebarGroupContent>
              <SidebarMenu>
                {navigationItems.map((item) => (
                  <SidebarMenuItem key={item.title} className="border-b border-border/40">
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div className="flex items-center w-full">
                            <SidebarMenuButton
                              className={cn(
                                "cursor-pointer flex-1 text-foreground/90 hover:text-foreground hover:bg-muted/50",
                                isActive(item.url) && "bg-transparent text-foreground font-medium"
                              )}
                              onClick={() => handleNavigate(item.url)}
                            >
                              <item.icon className="h-5 w-5" />
                              <span>{t(item.title)}</span>
                              {pendingUrl === item.url && (
                                <span className="ml-auto h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin opacity-80" />
                              )}
                            </SidebarMenuButton>
                          </div>
                        </TooltipTrigger>
                        {collapsed && (
                          <TooltipContent side={language === "ar" ? "left" : "right"}>
                            {t(item.title)}
                          </TooltipContent>
                        )}
                      </Tooltip>
                    </TooltipProvider>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </ScrollArea>

      </SidebarContent>
    </Sidebar>
  );
}

export default function LearnerPortalLayout() {
  const { t } = useLanguage();
  const navigate = useNavigate();
  const { user, loading: authLoading, logout } = useAuth();
  const { toast } = useToast();
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);

  const isLearner = user?.role === "learner";
  const learner = isLearner ? user.data : null;
  const location = useLocation();

  // Use cache to load UI instantly
  const { learnerData: cachedLearner, schoolData: cachedSchool, updateCache } = useLearnerPortalCache(learner?.id || "");
  
  const [learnerDetails, setLearnerDetails] = useState<any>(cachedLearner);
  const [schoolInfo, setSchoolInfo] = useState<any>(cachedSchool);
  const [loading, setLoading] = useState(!cachedLearner);

  // Update state when cached data arrives
  useEffect(() => {
    if (cachedLearner) {
      setLearnerDetails(cachedLearner);
      setLoading(false);
    }
    if (cachedSchool) {
      setSchoolInfo(cachedSchool);
    }
  }, [cachedLearner, cachedSchool]);

  useEffect(() => {
    if (!authLoading && !isLearner) {
      navigate("/auth", { replace: true });
    } else if (isLearner && learner) {
      fetchData();
    }
  }, [authLoading, isLearner, learner, navigate]);

  // Clear the sidebar spinner once the new page is open
  useEffect(() => {
    setPendingUrl(null);
  }, [location.pathname]);

  const fetchData = async () => {
    if (!learner) return;

    try {
      // Don't show loading if we have cached data
      if (!cachedLearner) {
        setLoading(true);
      }

      const baseLearner = learner;

      // Fetch school info and additional learner relations
      const [relationsResult, schoolResult] = await Promise.all([
        azureApi
          .from("grades")
          .select("id, name")
          .eq("id", baseLearner.current_grade_id)
          .maybeSingle(),
        azureApi.from("public_school_info").select("*").maybeSingle()
      ]);

      // Fetch stream data
      const { data: streamData } = baseLearner.current_stream_id 
        ? await azureApi
            .from("streams")
            .select("id, name")
            .eq("id", baseLearner.current_stream_id)
            .maybeSingle()
        : { data: null };

      // Fetch parent data if parent_id exists
      const { data: parentData } = baseLearner.parent_id
        ? await azureApi
            .from("parents")
            .select("*")
            .eq("id", baseLearner.parent_id)
            .maybeSingle()
        : { data: null };

      // Fetch house data if house_id exists
      const { data: houseData } = baseLearner.house_id
        ? await azureApi
            .from("houses")
            .select("id, name, color")
            .eq("id", baseLearner.house_id)
            .maybeSingle()
        : { data: null };

      // Build complete learner details from context data + fetched relations
      const learnerData = {
        ...baseLearner,
        current_grade: relationsResult.data,
        current_stream: streamData,
        parent: parentData,
        house: houseData,
      };

      // Update state and cache
      setLearnerDetails(learnerData);
      setSchoolInfo(schoolResult.data);
      await updateCache(learnerData, schoolResult.data);
    } catch (error: any) {
      console.error("Error fetching data:", error);
      // Even if fetching relations fails, use the base learner data from context
      if (learner) {
        setLearnerDetails(learner);
      }
      if (!cachedLearner) {
        toast({
          title: t("Error"),
          description: error.message,
          variant: "destructive",
        });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      navigate("/auth", { replace: true });
    }
  };

  const handleNavigate = async (url: string) => {
    if (location.pathname === url) return;
    setPendingUrl(url);
    try {
      // Finance only opens after the complete fee statement has been cached.
      await prefetchLearnerRoute(url, learner?.id);
      navigate(url);
    } catch (error: any) {
      console.error("Learner route prefetch error:", error);
      if (!url.startsWith("/learner-portal/fees")) {
        navigate(url);
        return;
      }
      toast({
        title: t("Unable to open Finance"),
        description: error.message || "The fee statement could not be loaded. Please try again.",
        variant: "destructive",
      });
    } finally {
      setPendingUrl(null);
    }
  };

  const isActive = (path: string) => {
    if (path === "/learner-portal") {
      return location.pathname === path;
    }
    return location.pathname.startsWith(path);
  };

  const { unreadCount: chatMessageCount } = useParentTeacherMessageNotifications({
    role: "learner",
    userId: learnerDetails?.id || cachedLearner?.id || null,
  });

  // School announcements sent by the school to parents (also delivered by SMS)
  const { unreadCount: schoolMessageCount } = useSchoolMessages(
    learnerDetails?.id || cachedLearner?.id || null,
    { notify: true }
  );

  const learnerMessageCount = chatMessageCount + schoolMessageCount;

  // Freeze the previously rendered page while the next one fades in, so a route
  // change never has a commit where neither page is on screen (the "white flash").
  const currentOutlet = useOutlet({
    learnerDetails: learnerDetails || cachedLearner,
    schoolInfo: schoolInfo || cachedSchool,
    refetch: fetchData,
  });
  const [renderedOutlet, setRenderedOutlet] = useState(currentOutlet);
  const [displayedPath, setDisplayedPath] = useState(location.pathname);
  const [transitionStage, setTransitionStage] = useState<"in" | "out">("in");

  useEffect(() => {
    if (location.pathname !== displayedPath) {
      setTransitionStage("out");
    } else {
      setRenderedOutlet(currentOutlet);
    }
  }, [location.pathname, displayedPath, currentOutlet]);

  // Show loading skeleton only on first load without cache
  if (authLoading || (loading && !cachedLearner)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-64 w-96" />
        </div>
      </div>
    );
  }

  if (!isLearner) {
    return null;
  }

  // Use cached data if available, otherwise wait for fresh data
  const displayLearner = learnerDetails || cachedLearner;
  const displaySchool = schoolInfo || cachedSchool;
  const schoolLogo = displaySchool?.logo_url || SCHOOL_LOGO;

  if (!displayLearner) {
    return null;
  }

  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full max-w-full overflow-x-hidden bg-background font-sans text-[15px]">
        {/* Sidebar - visible as drawer on mobile when triggered */}
        <LearnerSidebar onNavigate={handleNavigate} pendingUrl={pendingUrl} schoolInfo={displaySchool} />

        <div className="flex-1 min-w-0 max-w-full flex flex-col min-h-screen overflow-x-hidden">



          {/* Fixed Header */}
          <header className="fixed top-0 left-0 right-0 md:left-auto z-50 w-full border-b border-border/30 bg-card/70 backdrop-blur-lg supports-[backdrop-filter]:bg-card/60">
            <div className="flex h-14 md:h-16 lg:h-20 items-center justify-between px-4 md:px-6 gap-4 w-full">
              {/* Left - Sidebar Trigger (mobile) and School Logo */}
              <div className="flex items-center gap-3 md:gap-4 min-w-0 flex-1">
                <SidebarTrigger className="md:hidden flex-shrink-0 bg-transparent p-0 hover:bg-transparent">
                  <Menu className="!h-7 !w-7" />
                </SidebarTrigger>

                <div className="h-12 w-12 lg:h-16 lg:w-16 overflow-hidden rounded-t-none rounded-b-[2rem] flex-shrink-0 bg-background/20">
                  <img
                    src={schoolLogo}
                    alt={t("School Logo")}
                    className="h-full w-full object-contain p-0"
                  />
                </div>

                <div className="min-w-0 flex-1 text-center md:text-left">
                  <h1 className="text-base md:text-lg font-bold leading-tight text-foreground truncate">
                    {SCHOOL_NAME}
                  </h1>
                  <p className="hidden md:block text-sm text-muted-foreground">{t("Learner Portal")}</p>
                </div>
              </div>

              {/* Right - PWA Install Button, Notification, Name, and User Profile */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <PWAInstallButton />
                <LanguageSelector />

                <Button
                  variant="ghost"
                  size="icon"
                  className="relative h-9 w-9 rounded-full"
                  onClick={() => {
                    setPendingUrl(null);
                    navigate("/learner-portal/messages");
                  }}
                  aria-label={t("Messages")}
                >
                  <MessageCircle className="h-4 w-4" />
                  {learnerMessageCount > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white">
                      {learnerMessageCount > 9 ? "9+" : learnerMessageCount}
                    </span>
                  )}
                </Button>

                <div className="hidden lg:flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 rounded-full"
                    onClick={() => {
                      setPendingUrl(null);
                      navigate("/learner-portal/settings?section=notifications");
                    }}
                    aria-label={t("Notifications")}
                  >
                    <Bell className="h-4 w-4" />
                  </Button>
                  <span className="max-w-[220px] truncate text-sm font-medium text-foreground">
                    {displayLearner.first_name} {displayLearner.last_name}
                  </span>
                </div>
                
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" className="relative h-9 w-9 md:h-10 md:w-10 rounded-full p-0 hover:bg-transparent">
                      <Avatar className="h-9 w-9 md:h-10 md:w-10 cursor-pointer">
                        <AvatarImage src={displayLearner.photo_url} />
                        <AvatarFallback className="bg-gradient-to-br from-primary to-primary/80 text-primary-foreground font-semibold text-xs md:text-sm">
                          {displayLearner.first_name[0]}{displayLearner.last_name[0]}
                        </AvatarFallback>
                      </Avatar>
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>
                      <div className="flex flex-col space-y-1">
                        <p className="text-sm font-semibold">{displayLearner.first_name} {displayLearner.last_name}</p>
                        <p className="text-xs text-muted-foreground">{t("Admission:")} {displayLearner.admission_number}</p>
                      </div>
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => {
                      setPendingUrl(null);
                      navigate("/learner-portal/settings");
                    }} className="cursor-pointer">
                      <Settings className="mr-2 h-4 w-4" />

                      {t("Settings")}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => {
                      setPendingUrl(null);
                      navigate("/learner-portal/settings?changePassword=1");
                    }} className="cursor-pointer">
                      <Settings className="mr-2 h-4 w-4" />

                      {t("Change Password")}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleLogout} className="text-destructive cursor-pointer">
                      <LogOut className="mr-2 h-4 w-4" />

                      {t("Logout")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          {/* Main Content */}
          <main className="flex-1 min-w-0 max-w-full mb-16 md:mb-0 overflow-y-auto overflow-x-hidden relative pt-14 md:pt-16 lg:pt-20">
            <div
              className={cn(
                "min-w-0 max-w-full overflow-x-hidden transition-opacity duration-150 ease-in-out",
                transitionStage === "out" ? "opacity-0" : "opacity-100"
              )}
              onTransitionEnd={() => {
                if (transitionStage === "out") {
                  setDisplayedPath(location.pathname);
                  setRenderedOutlet(currentOutlet);
                  setTransitionStage("in");
                }
              }}
            >
              {renderedOutlet}
            </div>
            
            {/* Footer - Hidden on mobile (bottom nav takes that space) */}
            <div className="hidden md:block">
              <PortalFooter schoolInfo={displaySchool} />
            </div>
          </main>

          {/* Mobile Bottom Navigation */}
          <nav className="fixed bottom-0 left-0 right-0 z-[60] md:hidden border-t border-border/30 bg-card/70 backdrop-blur-lg supports-[backdrop-filter]:bg-card/60 safe-area-inset-bottom">
            <div className="flex items-stretch justify-around min-h-12 px-1 py-0.5">
              {navigationItems.filter((item) => item.title !== "Settings").map((item) => (
                <Button
                  key={item.url}
                  variant="ghost"
                  onClick={() => handleNavigate(item.url)}
                  style={isActive(item.url) ? { color: "hsl(var(--primary))" } : undefined}
                  className={cn(
                    "h-10 min-w-0 flex-1 flex-col gap-0.5 rounded-md px-1 py-0.5 text-[11px] font-medium leading-tight transition-all bg-transparent hover:bg-transparent",
                    !isActive(item.url) && "text-muted-foreground hover:text-foreground"
                  )}
                >
                  {pendingUrl === item.url ? (
                    <span className="h-4 w-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
                  ) : (
                    <item.icon className={cn("h-5 w-5 transition-transform", isActive(item.url) && "scale-110")} />
                  )}
                  <span className="max-w-full truncate">{t(item.title)}</span>
                </Button>
              ))}
            </div>
          </nav>
        </div>

        {/* PWA Install Prompt */}
        <PWAInstallPrompt />
      </div>
    </SidebarProvider>
  );
}
