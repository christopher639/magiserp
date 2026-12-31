import { useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Input } from "@/components/ui/input";
import { useLanguage } from "@/contexts/LanguageContext";

interface Grade {
  id: string;
  name: string;
  learner_count?: number;
  stream_count?: number;
}

interface GradeSelectProps {
  grades: Grade[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  showCounts?: boolean;
}

export function GradeSelect({
  grades,
  value,
  onValueChange,
  placeholder = "Select grade",
  disabled = false,
  loading = false,
  className,
  showCounts = false,
}: GradeSelectProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedGrade = grades.find((grade) => grade.id === value);
  const filtered = search.trim()
    ? grades.filter((g) => g.name.toLowerCase().includes(search.toLowerCase()))
    : grades;

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(""); }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className={cn("w-full justify-between font-normal", className)}
          disabled={disabled || loading}
        >
          {loading ? (
            "Loading..."
          ) : selectedGrade ? (
            <span className="truncate">{selectedGrade.name}</span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[320px] sm:w-[400px] p-0" align="start">
        <div className="border-b px-3 py-2">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("Search grades...")}
            className="h-8 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 text-sm"
            autoFocus
          />
        </div>
        <ScrollArea className="h-[280px]" alwaysVisible>
          <div className="grid grid-cols-2 gap-1 p-2">
            {filtered.length === 0 ? (
              <div className="col-span-2 py-6 text-center text-sm text-muted-foreground">

                {t("No grade found.")}
              </div>
            ) : (
              filtered.map((grade) => (
                <div
                  key={grade.id}
                  onClick={() => {
                    onValueChange(grade.id);
                    setOpen(false);
                    setSearch("");
                  }}
                  className={cn(
                    "relative flex cursor-pointer select-none items-center rounded-md px-3 py-2 text-sm outline-none transition-colors",
                    "hover:bg-accent hover:text-accent-foreground",
                    value === grade.id && "bg-accent text-accent-foreground"
                  )}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4 shrink-0",
                      value === grade.id ? "opacity-100" : "opacity-0"
                    )}
                  />
                  <div className="flex flex-col min-w-0">
                    <span className="truncate font-medium">{grade.name}</span>
                    {showCounts && (grade.learner_count !== undefined || grade.stream_count !== undefined) && (
                      <span className="text-xs text-muted-foreground truncate">
                        {grade.learner_count || 0}  {t("learners •")} {grade.stream_count || 0}  {t("streams")}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
}
