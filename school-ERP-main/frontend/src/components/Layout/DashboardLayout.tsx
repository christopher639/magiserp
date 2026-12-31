import { useState, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useAuth } from "@/contexts/AuthContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { OfflineIndicator } from "@/components/OfflineIndicator";
import { NotificationsDropdown } from "@/components/NotificationsDropdown";
import { LanguageSelector } from "@/components/LanguageSelector";
import { AdminSearchBar } from "@/components/AdminSearchBar";
import { SCHOOL_NAME } from "@/constants/school";
import { useAdminNavigation } from "@/hooks/useAdminNavigation";
import { useUIStyles } from "@/hooks/useUIStyles";
import { RightSidePanel } from "@/components/Layout/RightSidePanel";
import { SystemUpdateModal } from "@/components/SystemUpdateModal";
import { GlobalContextMenu } from "@/components/GlobalContextMenu";
import { SCHOOL_LOGO } from "@/constants/school";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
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
import {
  LayoutDashboard,
  Users,
  GraduationCap,
  DollarSign,
  UserCheck,
  Settings,
  FileText,
  LogOut,
  School,
  UserCog,
  ShieldCheck,
  MessageSquare,
  User,
  PanelLeftClose,
  PanelLeft,
  ChevronLeft,
  ChevronRight,
  Menu,
  HardDrive,
  Coins,
  Bell,
  Moon,
  Sun,
  Monitor,
  Loader2,
  Unlock,
  Search,
  X,
  Newspaper,
  Images,
  BookOpen,
  Home,
  Building2,
  Calendar,
  FileCheck,
} from "lucide-react";
import { useTheme } from "next-themes";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface DashboardLayoutProps {
  children: React.ReactNode;
}

// Theme toggle component for dark/light/system mode
function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const { t: translateTheme } = useLanguage();

  const cycleTheme = () => {
    if (theme === "light") {
      setTheme("dark");
    } else if (theme === "dark") {
      setTheme("system");
    } else {
      setTheme("light");
    }
  };

  const getIcon = () => {
    if (theme === "dark") return <Moon className="h-5 w-5" />;
    if (theme === "light") return <Sun className="h-5 w-5" />;
    return <Monitor className="h-5 w-5" />;
  };

  const getTooltip = () => {
    if (theme === "dark") return translateTheme("Dark mode (click for system)");
    if (theme === "light") return translateTheme("Light mode (click for dark)");
    return translateTheme("System mode (click for light)");
  };

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="ghost" size="icon" onClick={cycleTheme} className="h-9 w-9">
            {getIcon()}
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          {getTooltip()}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

// Icon color values (actual hex/rgb for inline styles to override theme)
const iconColorValues: Record<string, string> = {
  "Dashboard": "#0ea5e9",      // sky-500
  "Learners": "#10b981",       // emerald-500
  "Parents": "#f97316",        // orange-500
  "Grades & Streams": "#8b5cf6", // violet-500
  "Houses": "#f59e0b",         // amber-500
  "Learning Areas": "#14b8a6", // teal-500
  "Timetable": "#f43f5e",      // rose-500
  "Release Marks": "#84cc16",  // lime-500
  "Teachers": "#6366f1",       // indigo-500
  "Departments": "#f97316",    // orange-500
  "Non-Teaching Staff": "#06b6d4", // cyan-500
  "Finance": "#16a34a",        // green-600
  "Fee Discounts": "#db2777",  // pink-600
  "Academic Settings": "#a855f7", // purple-500
  "Programs": "#d946ef",       // fuchsia-500
  "Blogs": "#ec4899",          // pink-500
  "Gallery": "#eab308",        // yellow-500
  "Messages": "#3b82f6",  // blue-500
  "Admissions": "#059669",     // emerald-600
  "Applications": "#0891b2",   // cyan-600
  "Alumni": "#d97706",         // amber-600
  "Learner Reports": "#ea580c", // orange-600
  "Users & Roles": "#7c3aed",  // violet-600
  "Activities": "#0d9488",     // teal-600
  "Offline Storage": "#64748b", // slate-500
  "Settings": "#71717a",       // zinc-500
};

// Helper function to get icon color value
const getIconColor = (name: string): string => {
  return iconColorValues[name] || "#64748b";
};

// Main navigation items
const navigation = [
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, roles: ["admin", "finance"] },
  { name: "Learners", href: "/learners", icon: Users, roles: ["admin", "teacher", "finance"] },
  { name: "Parents", href: "/parents", icon: Users, roles: ["admin"] },
  { name: "Learner Reports", href: "/bulk-learner-reports", icon: FileText, roles: ["admin", "finance"] },
  { name: "Grades & Streams", href: "/grades", icon: GraduationCap, roles: ["admin", "teacher", "finance"] },
  { name: "Houses", href: "/houses", icon: Home, roles: ["admin", "finance"] },
  { name: "Learning Areas", href: "/learning-areas", icon: BookOpen, roles: ["admin", "finance"] },
  { name: "Timetable", href: "/timetable", icon: Calendar, roles: ["admin", "finance"] },
  { name: "Release Marks", href: "/release-marks", icon: Unlock, roles: ["admin", "finance"] },
  { name: "Teachers", href: "/teachers", icon: UserCog, roles: ["admin", "finance"] },
  { name: "Departments", href: "/departments", icon: Building2, roles: ["admin", "finance"] },
  { name: "Non-Teaching Staff", href: "/non-teaching-staff", icon: Users, roles: ["admin", "finance"] },
  { name: "Finance", href: "/fees", icon: DollarSign, roles: ["admin", "finance"] },
  { name: "Academic Settings", href: "/academic-settings", icon: Settings, roles: ["admin", "finance"] },
  { name: "Programs", href: "/programs", icon: BookOpen, roles: ["admin", "finance"] },
  { name: "Blogs", href: "/blogs", icon: Newspaper, roles: ["admin", "finance"] },
  { name: "Gallery", href: "/gallery", icon: Images, roles: ["admin", "finance"] },
  { name: "Messages", href: "/communication", icon: MessageSquare, roles: ["admin", "finance"] },
  
  { name: "Applications", href: "/applications", icon: FileCheck, roles: ["admin", "finance"] },
  { name: "Alumni", href: "/alumni", icon: GraduationCap, roles: ["admin", "teacher", "finance"] },
  { name: "Users & Roles", href: "/users", icon: ShieldCheck, roles: ["admin", "finance"] },
  { name: "Activities", href: "/activities", icon: FileText, roles: ["admin", "finance"] },
  { name: "Offline Storage", href: "/offline-storage", icon: HardDrive, roles: ["admin", "finance"] },
  { name: "Settings", href: "/settings", icon: Settings, roles: ["admin", "finance"] },
];

function AppSidebar({ onNavigate, isNavigating, pendingPath }: { onNavigate: (path: string) => void; isNavigating: boolean; pendingPath: string | null }) {
  const { language, t: translateSidebar } = useLanguage();
  const location = useLocation();
  const { user } = useAuth();
  const { state, isMobile, openMobile } = useSidebar();
  const collapsed = state === "collapsed";
  const { getSidebarClass, getSidebarStyle, getSidebarTextType, isGradientSidebar, loading: stylesLoading } = useUIStyles();
  const [navSearchQuery, setNavSearchQuery] = useState("");

  const filteredNav = useMemo(() => {
    const roleFiltered = navigation.filter(
      (item) => !item.roles || item.roles.includes(user?.role === "developer" ? "admin" : (user?.role || ""))
    );
    
    if (!navSearchQuery.trim()) return roleFiltered;
    
    return roleFiltered.filter((item) =>
      item.name.toLowerCase().includes(navSearchQuery.toLowerCase())
    );
  }, [user?.role, navSearchQuery]);

  const handleNavClick = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    onNavigate(href);
  };

  const sidebarClass = getSidebarClass();
  const sidebarStyle = getSidebarStyle();
  const isGradient = isGradientSidebar();
  const sidebarTextType = getSidebarTextType();
  
  // Determine if we should use light text styling (for gradient or dark hex colors)
  const useLightText = isGradient && sidebarTextType !== 'dark';

  return (
    <Sidebar
      side={language === "ar" ? "right" : "left"}
      collapsible="icon"
      className={cn(sidebarClass, "relative overflow-hidden", language === "ar" ? "border-l" : "border-r")}
      style={sidebarStyle}
    >
      {/* Decorative bubble pattern */}
      <div className="absolute inset-0 pointer-events-none opacity-10">
        <div className="absolute top-0 left-0 w-20 h-20 bg-white rounded-full -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-32 h-32 bg-white rounded-full translate-x-1/3 translate-y-1/3" />
        <div className="absolute top-1/3 right-0 w-16 h-16 bg-white rounded-full translate-x-1/2" />
        <div className="absolute top-2/3 left-0 w-12 h-12 bg-white rounded-full -translate-x-1/2" />
        <div className="absolute top-1/2 left-1/2 w-8 h-8 bg-white rounded-full -translate-x-1/2 -translate-y-1/2" />
      </div>

      {/* Sidebar navigation starts directly below the decorative background. */}



      

      {/* Search Filter - Only visible when expanded */}
      {!collapsed && (
        <div className="px-3 pt-6 pb-2 relative z-10">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              type="text"
              placeholder={translateSidebar("Search pages...")}
              value={navSearchQuery}
              onChange={(e) => setNavSearchQuery(e.target.value)}
              className="h-8 pl-8 pr-8 text-sm bg-white border-border placeholder:text-slate-400 focus-visible:ring-primary/30 !text-slate-900 dark:!text-slate-900 dark:placeholder:text-slate-500"
            />
            {navSearchQuery && (
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "absolute right-1 top-1/2 -translate-y-1/2 h-6 w-6",
                  useLightText ? "text-white/70 hover:text-white hover:bg-white/10" : isGradient ? "text-slate-900/70 hover:text-slate-900 hover:bg-black/10" : ""
                )}
                onClick={() => setNavSearchQuery("")}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
        </div>
      )}

      <SidebarContent className="relative z-10 flex flex-col h-full overflow-hidden">
        {/* Scrollable navigation area */}
        <ScrollArea className="flex-1 scrollbar-visible" alwaysVisible>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {filteredNav.map((item) => {
                  const isActive = location.pathname === item.href;
                  const isPending = pendingPath === item.href;
                  const isDashboard = item.name === "Dashboard";
                  const iconColor = getIconColor(item.name);
                  return (
                    <SidebarMenuItem key={item.name} className="border-b border-border/40">
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="flex items-center w-full">
                              <SidebarMenuButton
                                isActive={isActive}
                                className={cn(
                                  "cursor-pointer flex-1",
                                  useLightText && "text-white/90 hover:text-white hover:bg-white/10",
                                  !useLightText && isGradient && "text-slate-900/90 hover:text-slate-900 hover:bg-black/10",
                                  isActive && (useLightText 
                                    ? "bg-white/20 text-white font-medium" 
                                    : isGradient 
                                      ? "bg-black/20 text-slate-900 font-medium"
                                      : "bg-primary text-primary-foreground"),
                                  isPending && "opacity-70"
                                )}
                                onClick={(e) => handleNavClick(e, item.href)}
                              >
                                {isPending ? (
                                  <Loader2 className="h-5 w-5 animate-spin" />
                                ) : (
                                  <item.icon className="h-5 w-5" color="#ffffff" stroke="#ffffff" />
                                )}
                                <span>{translateSidebar(item.name)}</span>
                              </SidebarMenuButton>
                              {isDashboard && !collapsed && (
                                <SidebarTrigger
                                  className={cn(
                                  "h-7 w-7 p-0 shrink-0 rounded-md transition-colors",
                                  language === "ar" ? "ml-1" : "mr-1",
                                    useLightText 
                                      ? "text-white/70 hover:text-white hover:bg-white/10" 
                                      : isGradient 
                                        ? "text-slate-900/70 hover:text-slate-900 hover:bg-black/10"
                                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                  )}
                                >
                                  {language === "ar" ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
                                </SidebarTrigger>
                              )}
                              {isDashboard && collapsed && (
                                <SidebarTrigger
                                  className={cn(
                                  "absolute h-6 w-6 p-0 shrink-0 rounded-md transition-colors",
                                  language === "ar" ? "left-1" : "right-1",
                                    useLightText 
                                      ? "text-white/70 hover:text-white hover:bg-white/10" 
                                      : isGradient 
                                        ? "text-slate-900/70 hover:text-slate-900 hover:bg-black/10"
                                        : "text-muted-foreground hover:text-foreground hover:bg-muted"
                                  )}
                                >
                                  {language === "ar" ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                                </SidebarTrigger>
                              )}
                            </div>
                          </TooltipTrigger>
                          {collapsed && (
                            <TooltipContent side={language === "ar" ? "left" : "right"}>
                              {translateSidebar(item.name)}
                            </TooltipContent>
                          )}
                        </Tooltip>
                      </TooltipProvider>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </ScrollArea>

      </SidebarContent>
    </Sidebar>
  );
}

// Global cache for user profile to prevent re-fetching on every route change
let profileCache: { full_name: string; avatar_url: string | null } | null = null;
let profileCacheUserId: string | null = null;

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const { language, t: translateDashboard } = useLanguage();
  const [profile, setProfile] = useState<any>(profileCache);
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { toast } = useToast();
  const { schoolInfo } = useSchoolInfo();
  const { navigateTo, isNavigating, pendingPath } = useAdminNavigation();
  const schoolLogo = schoolInfo?.logo_url || SCHOOL_LOGO;

  const handleLogout = async () => {
    // Clear profile cache on logout
    profileCache = null;
    profileCacheUserId = null;
    await logout();
    toast({
      title: translateDashboard("Logged out"),
      description: translateDashboard("You have been successfully logged out."),
    });
    navigate("/");
  };

  useEffect(() => {
    if (user && user.id !== profileCacheUserId) {
      loadProfile();
    } else if (user && profileCache) {
      setProfile(profileCache);
    }
  }, [user]);

  useEffect(() => {
    const onAddLearner = () => navigateTo("/learners/add");
    window.addEventListener("admin:add-learner", onAddLearner as EventListener);
    return () => window.removeEventListener("admin:add-learner", onAddLearner as EventListener);
  }, [navigateTo]);

  const loadProfile = async () => {
    try {
      if (user?.role === "admin" || user?.role === "developer" || user?.role === "finance") {
        const { data, error } = await azureApi
          .from("profiles")
          .select("full_name, avatar_url")
          .eq("id", user?.id)
          .maybeSingle();
        
        const profileData = {
          full_name: data?.full_name || user?.data?.email || "User",
          avatar_url: data?.avatar_url || null,
        };
        
        // Update cache
        profileCache = profileData;
        profileCacheUserId = user?.id || null;
        setProfile(profileData);
      } else if (user?.role === "teacher") {
        const profileData = {
          full_name: `${user.data.first_name} ${user.data.last_name}`,
          avatar_url: null,
        };
        profileCache = profileData;
        profileCacheUserId = user?.id || null;
        setProfile(profileData);
      } else if (user?.role === "learner") {
        const profileData = {
          full_name: `${user.data.first_name} ${user.data.last_name}`,
          avatar_url: user.data.photo_url,
        };
        profileCache = profileData;
        profileCacheUserId = user?.id || null;
        setProfile(profileData);
      }
    } catch (error) {
      console.error("Error loading profile:", error);
      const fallbackProfile = {
        full_name: user?.data?.email || "User",
        avatar_url: null,
      };
      profileCache = fallbackProfile;
      profileCacheUserId = user?.id || null;
      setProfile(fallbackProfile);
    }
  };

  const getInitials = () => {
    if (!profile?.full_name) {
      // Try to get initials from email if no full name
      if (user?.data?.email) {
        return user.data.email[0].toUpperCase();
      }
      return "U";
    }
    return profile.full_name
      .split(" ")
      .map((n: string) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2);
  };

  const { getPageBackgroundClass, getPageBackgroundStyle, getTopbarClass, getBottomNavClass } = useUIStyles();
  const displayName =
    profile?.full_name ||
    user?.data?.email?.split("@")[0] ||
    "User";

  return (
    <SidebarProvider>
      <GlobalContextMenu>
        <div
          dir={language === "ar" ? "rtl" : "ltr"}
          className={cn("admin-portal relative h-screen w-full flex flex-col overflow-hidden", getPageBackgroundClass())}
          style={getPageBackgroundStyle()}
        >
        <div
          className={cn(
            "pointer-events-none absolute top-0 left-0 right-0 h-0.5 bg-primary/80 transition-all duration-300",
            isNavigating ? "opacity-100" : "opacity-0",
          )}
        />
        {/* Top Header - Full Width at the very top */}
        <header className={cn(
          "sticky top-0 z-40 flex h-14 md:h-16 lg:h-20 shrink-0 items-center gap-2 md:gap-3 border-b px-2 sm:px-3 md:px-6 w-full relative",
          getTopbarClass()
        )}>
          <SidebarTrigger className="lg:hidden bg-transparent p-0 hover:bg-transparent">
            <Menu className="!h-7 !w-7 md:!h-8 md:!w-8" />
          </SidebarTrigger>
          
          {/* School Logo and Name */}
          <div className="order-1 flex items-center gap-2 min-w-0 sm:justify-center md:justify-start">
            <div className="h-10 w-10 md:h-12 md:w-12 lg:h-16 lg:w-16 overflow-hidden rounded-t-none rounded-b-[2rem] flex-shrink-0">
              <img
                src={schoolLogo}
                alt={translateDashboard("School Logo")}
                className="h-full w-full object-contain p-0"
              />
            </div>
            <span className="font-semibold text-sm md:text-base truncate min-w-0 max-w-[160px] sm:max-w-none leading-tight text-center sm:text-center md:text-left">
              {SCHOOL_NAME}
            </span>
          </div>
          
          {/* Admin search stays between the brand and controls, moving left in RTL. */}
          {(user?.role === "admin" || user?.role === "developer") && (
            <div className={cn(
              "hidden min-w-0 flex-1 max-w-2xl px-4 lg:flex",
              language === "ar" ? "order-3" : "order-2",
            )}>
              <div className="w-full">
                <AdminSearchBar />
              </div>
            </div>
          )}

          <div className={cn(
            "flex items-center gap-1 sm:gap-2 md:gap-3 flex-shrink-0",
            language === "ar" ? "order-2" : "order-3 ml-auto",
          )}>
            <LanguageSelector />
            <span className="hidden sm:inline-flex items-center text-base font-medium text-muted-foreground max-w-[200px] truncate">
              {displayName}
            </span>
            <NotificationsDropdown />
            <ThemeToggle />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="relative h-9 w-9 md:h-10 md:w-10 rounded-full p-0 hover:bg-transparent">
                  <Avatar className="h-9 w-9 md:h-10 md:w-10 cursor-pointer ring-2 ring-primary/20 hover:ring-primary/40 transition-all">
                    <AvatarImage src={profile?.avatar_url} />
                    <AvatarFallback className="bg-gradient-to-br from-primary to-primary/80 text-primary-foreground font-semibold text-xs md:text-sm">
                      {getInitials()}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onClick={() => navigateTo("/profile")} className="cursor-pointer">
                  <User className="mr-2 h-4 w-4" />

                  {translateDashboard("Profile")}
                </DropdownMenuItem>
                {(user?.role === "admin" || user?.role === "developer") && (
                  <DropdownMenuItem onClick={() => navigateTo("/settings")} className="cursor-pointer">
                    <Settings className="mr-2 h-4 w-4" />

                    {translateDashboard("Settings")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive">
                  <LogOut className="mr-2 h-4 w-4" />

                  {translateDashboard("Logout")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        {/* Main Layout - Sidebar + Content below the header */}
        <div className="flex-1 flex overflow-hidden">
          <AppSidebar onNavigate={navigateTo} isNavigating={isNavigating} pendingPath={pendingPath} />
          
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Main content area with Right Side Panel */}
            <div className="flex-1 flex overflow-hidden">
              <div className="flex-1 overflow-auto px-1.5 sm:px-3 md:px-5 lg:px-6 xl:px-8 py-2 sm:py-3 md:py-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6">
                <div className="admin-page-shell">
                  {children}
                </div>
              </div>
              
              {/* Right Side Panel - Gmail Style */}
              {(user?.role === "admin" || user?.role === "developer" || user?.role === "finance") && <RightSidePanel />}
            </div>
          </div>
        </div>
        
        {/* Bottom Navigation - Mobile Only */}
        <BottomNavigation onNavigate={navigateTo} isNavigating={isNavigating} pendingPath={pendingPath} />
        
        <OfflineIndicator />
        <SystemUpdateModal />
        </div>
      </GlobalContextMenu>
    </SidebarProvider>
  );
}

// Bottom Navigation Component for mobile
function BottomNavigation({ onNavigate, isNavigating, pendingPath }: { onNavigate: (path: string) => void; isNavigating: boolean; pendingPath: string | null }) {
  const { t: translateBottomNavigation } = useLanguage();
  const location = useLocation();
  const { user } = useAuth();
  const { getBottomNavClass } = useUIStyles();
  
  // Only show for admin, finance, and visitor on small screens
  if (!["admin", "developer", "finance"].includes(user?.role || "")) return null;
  
  const bottomNavItems = [
    { name: "Home", href: "/dashboard", icon: LayoutDashboard },
    { name: "Learners", href: "/learners", icon: Users },
    { name: "Fees", href: "/fees", icon: DollarSign },
    { name: "Settings", href: "/settings", icon: Settings },
  ];

  const handleNavClick = (e: React.MouseEvent, href: string) => {
    e.preventDefault();
    onNavigate(href);
  };
  
  return (
    <nav className={cn(
      "fixed bottom-0 left-0 right-0 z-50 lg:hidden border-t safe-area-inset-bottom",
      getBottomNavClass()
    )}>
      <div className="flex items-stretch justify-around min-h-12 px-1 py-0">
        {bottomNavItems.map((item) => {
          const isActive = location.pathname === item.href;
          const isPending = pendingPath === item.href;
          return (
            <button
              key={item.name}
              onClick={(e) => handleNavClick(e, item.href)}
              className={cn(
                "group h-10 min-w-0 flex-1 flex flex-col items-center justify-center gap-0.5 rounded-md bg-transparent px-1 py-0 text-[10px] font-medium leading-tight hover:bg-transparent active:bg-transparent",
                isPending && "opacity-70"
              )}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin text-primary" />
              ) : (
                <item.icon
                  className={cn(
                    "h-4 w-4 transition-colors",
                    isActive ? "text-primary" : "text-muted-foreground group-hover:text-primary group-active:text-primary",
                  )}
                />
              )}
              <span className="max-w-full truncate text-muted-foreground">{translateBottomNavigation(item.name)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
