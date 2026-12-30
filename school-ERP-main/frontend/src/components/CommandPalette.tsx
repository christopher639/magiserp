import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { Search, Sparkles } from "lucide-react";

type CommandAction = {
  label: string;
  keywords?: string;
  shortcut?: string;
  onSelect: () => void;
  disabled?: boolean;
};

export function CommandPalette() {
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const isCmdK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (isCmdK) {
        event.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    const onOpenEvent = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("app:open-command-palette", onOpenEvent as EventListener);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("app:open-command-palette", onOpenEvent as EventListener);
    };
  }, []);

  const routes = useMemo(
    () => [
      { label: "Dashboard", path: "/dashboard" },
      { label: "Learners", path: "/learners" },
      { label: "Grades & Streams", path: "/grades" },
      { label: "Learning Areas", path: "/learning-areas" },
      { label: "Teachers", path: "/teachers" },
      { label: "Departments", path: "/departments" },
      { label: "Non-Teaching Staff", path: "/non-teaching-staff" },
      { label: "Finance", path: "/fees" },
      { label: "Communication", path: "/communication" },
      { label: "Admissions", path: "/admissions" },
      { label: "Applications", path: "/applications" },
      { label: "Academic Settings", path: "/academic-settings" },
      { label: "Timetable", path: "/timetable" },
      { label: "Users & Roles", path: "/users" },
      { label: "Settings", path: "/settings" },
    ],
    [],
  );

  const actions: CommandAction[] = useMemo(
    () => [
      {
        label: "Add Learner",
        keywords: "new learner admission student",
        shortcut: "A",
        onSelect: () => {
          window.dispatchEvent(new CustomEvent("admin:add-learner"));
        },
      },
      {
        label: "Export Learners",
        keywords: "export learners csv pdf",
        onSelect: () => {
          window.dispatchEvent(new CustomEvent("admin:export-learners"));
        },
      },
      {
        label: "Open Shortcut Help",
        keywords: "shortcuts help keyboard",
        shortcut: "?",
        onSelect: () => {
          window.dispatchEvent(new CustomEvent("app:open-shortcuts"));
        },
      },
    ],
    [],
  );

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Search pages or actions..." />
      <CommandList>
        <CommandEmpty>No results found.</CommandEmpty>
        <CommandGroup heading="Pages">
          {routes.map((route) => (
            <CommandItem
              key={route.path}
              onSelect={() => {
                setOpen(false);
                if (location.pathname !== route.path) {
                  navigate(route.path);
                }
              }}
            >
              <Search className="mr-2 h-4 w-4" />
              <span>{route.label}</span>
              <CommandShortcut>Go</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Actions">
          {actions.map((action) => (
            <CommandItem
              key={action.label}
              onSelect={() => {
                setOpen(false);
                action.onSelect();
              }}
            >
              <Sparkles className="mr-2 h-4 w-4" />
              <span>{action.label}</span>
              {action.shortcut && <CommandShortcut>{action.shortcut}</CommandShortcut>}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
