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
import { useLanguage } from "@/contexts/LanguageContext";

type CommandAction = {
  label: string;
  keywords?: string;
  shortcut?: string;
  onSelect: () => void;
  disabled?: boolean;
};

export function CommandPalette() {
  const { t } = useLanguage();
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
      { label: t("Dashboard"), path: "/dashboard" },
      { label: t("Learners"), path: "/learners" },
      { label: t("Grades & Streams"), path: "/grades" },
      { label: t("Learning Areas"), path: "/learning-areas" },
      { label: t("Teachers"), path: "/teachers" },
      { label: t("Departments"), path: "/departments" },
      { label: t("Non-Teaching Staff"), path: "/non-teaching-staff" },
      { label: t("Finance"), path: "/fees" },
      { label: t("Communication"), path: "/communication" },
      { label: t("Admissions"), path: "/admissions" },
      { label: t("Applications"), path: "/applications" },
      { label: t("Academic Settings"), path: "/academic-settings" },
      { label: t("Timetable"), path: "/timetable" },
      { label: t("Users & Roles"), path: "/users" },
      { label: t("Settings"), path: "/settings" },
    ],
    [],
  );

  const actions: CommandAction[] = useMemo(
    () => [
      {
        label: t("Add Learner"),
        keywords: "new learner admission student",
        shortcut: "A",
        onSelect: () => {
          window.dispatchEvent(new CustomEvent("admin:add-learner"));
        },
      },
      {
        label: t("Export Learners"),
        keywords: "export learners csv pdf",
        onSelect: () => {
          window.dispatchEvent(new CustomEvent("admin:export-learners"));
        },
      },
      {
        label: t("Open Shortcut Help"),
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
      <CommandInput placeholder={t("Search pages or actions...")} />
      <CommandList>
        <CommandEmpty>{t("No results found.")}</CommandEmpty>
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
              <CommandShortcut>{t("Go")}</CommandShortcut>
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
