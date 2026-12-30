import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTheme } from "next-themes";
import { useAuth } from "@/contexts/AuthContext";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuLabel,
  ContextMenuSeparator,
  ContextMenuShortcut,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  RotateCw,
  Link2,
  LayoutDashboard,
  Users,
  UserCog,
  DollarSign,
  FileText,
  Settings,
  User,
  Keyboard,
  Sparkles,
  Sun,
  Moon,
  Monitor,
  Plus,
} from "lucide-react";

type GlobalContextMenuProps = {
  children: ReactNode;
};

export function GlobalContextMenu({ children }: GlobalContextMenuProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { theme, setTheme } = useTheme();
  const isMobile = useIsMobile();

  if (isMobile) {
    return <>{children}</>;
  }

  const role = user?.role || "guest";
  const isAdmin = role === "admin" || role === "developer";
  const isFinance = role === "finance";
  const isVisitor = false;
  const isTeacher = role === "teacher";
  const isLearner = role === "learner";

  const homePath = isTeacher
    ? "/teacher-portal"
    : isLearner
      ? "/learner-portal"
      : "/dashboard";

  const profilePath = isTeacher
    ? "/teacher-portal/profile"
    : isLearner
      ? "/learner-portal/profile"
      : "/profile";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
    } catch {
      // ignore clipboard errors
    }
  };

  const openShortcuts = () => {
    window.dispatchEvent(new CustomEvent("app:open-shortcuts"));
  };

  const openCommandPalette = () => {
    window.dispatchEvent(new CustomEvent("app:open-command-palette"));
  };

  const addLearner = () => {
    window.dispatchEvent(new CustomEvent("admin:add-learner"));
  };

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <div className="contents">{children}</div>
      </ContextMenuTrigger>
      <ContextMenuContent className="w-64">
        <ContextMenuLabel>Quick Actions</ContextMenuLabel>
        <ContextMenuItem onClick={() => window.location.reload()}>
          <RotateCw className="mr-2 h-4 w-4" />
          Reload
          <ContextMenuShortcut>Ctrl+R</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onClick={handleCopyLink}>
          <Link2 className="mr-2 h-4 w-4" />
          Copy Page Link
        </ContextMenuItem>
        <ContextMenuSeparator />

        <ContextMenuLabel>Navigation</ContextMenuLabel>
        <ContextMenuItem onClick={() => navigate(homePath)}>
          <LayoutDashboard className="mr-2 h-4 w-4" />
          Home
        </ContextMenuItem>
        {(isAdmin || isFinance || isVisitor) && (
          <>
            <ContextMenuItem onClick={() => navigate("/learners")}>
              <Users className="mr-2 h-4 w-4" />
              Learners
            </ContextMenuItem>
            <ContextMenuItem onClick={() => navigate("/teachers")}>
              <UserCog className="mr-2 h-4 w-4" />
              Teachers
            </ContextMenuItem>
            <ContextMenuItem onClick={() => navigate("/fees")}>
              <DollarSign className="mr-2 h-4 w-4" />
              Finance
            </ContextMenuItem>
            <ContextMenuItem onClick={() => navigate("/bulk-learner-reports")}>
              <FileText className="mr-2 h-4 w-4" />
              Learner Reports
            </ContextMenuItem>
            <ContextMenuItem onClick={() => navigate("/settings")}>
              <Settings className="mr-2 h-4 w-4" />
              Settings
            </ContextMenuItem>
          </>
        )}
        <ContextMenuItem onClick={() => navigate(profilePath)}>
          <User className="mr-2 h-4 w-4" />
          Profile
        </ContextMenuItem>
        <ContextMenuSeparator />

        <ContextMenuLabel>Actions</ContextMenuLabel>
        {(isAdmin || isFinance) && (
          <>
            <ContextMenuItem onClick={addLearner}>
              <Plus className="mr-2 h-4 w-4" />
              Add Learner
            </ContextMenuItem>
          </>
        )}
        <ContextMenuItem onClick={openCommandPalette}>
          <Sparkles className="mr-2 h-4 w-4" />
          Command Palette
          <ContextMenuShortcut>Ctrl+K</ContextMenuShortcut>
        </ContextMenuItem>
        <ContextMenuItem onClick={openShortcuts}>
          <Keyboard className="mr-2 h-4 w-4" />
          Shortcut Help
          <ContextMenuShortcut>?</ContextMenuShortcut>
        </ContextMenuItem>

        <ContextMenuSeparator />
        <ContextMenuSub>
          <ContextMenuSubTrigger>
            {theme === "dark" ? (
              <Moon className="mr-2 h-4 w-4" />
            ) : theme === "light" ? (
              <Sun className="mr-2 h-4 w-4" />
            ) : (
              <Monitor className="mr-2 h-4 w-4" />
            )}
            Theme
          </ContextMenuSubTrigger>
          <ContextMenuSubContent>
            <ContextMenuItem onClick={() => setTheme("light")}>
              <Sun className="mr-2 h-4 w-4" />
              Light
            </ContextMenuItem>
            <ContextMenuItem onClick={() => setTheme("dark")}>
              <Moon className="mr-2 h-4 w-4" />
              Dark
            </ContextMenuItem>
            <ContextMenuItem onClick={() => setTheme("system")}>
              <Monitor className="mr-2 h-4 w-4" />
              System
            </ContextMenuItem>
          </ContextMenuSubContent>
        </ContextMenuSub>
      </ContextMenuContent>
    </ContextMenu>
  );
}
