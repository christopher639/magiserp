import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLanguage, type Language } from "@/contexts/LanguageContext";
import { cn } from "@/lib/utils";

const languages: Array<{ code: Language; flagImage: string; label: string }> = [
  { code: "ar", flagImage: "/flag-ye-language.png", label: "العربية" },
  { code: "en", flagImage: "/flag-us-language.png", label: "English" },
];

export function LanguageSelector({ inSettings = false }: { inSettings?: boolean }) {
  const { language, setLanguage, t } = useLanguage();
  const selectedLanguage = languages.find((item) => item.code === language) ?? languages[1];
  const selectedLanguageLabel = t(selectedLanguage.label);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant={inSettings ? "outline" : "ghost"}
          size={inSettings ? "default" : "icon"}
          className={cn(
            "shrink-0",
            inSettings ? "gap-2" : "h-9 w-9 md:h-10 md:w-10",
          )}
          aria-label={`${t("Preferred language")}: ${selectedLanguageLabel}`}
          title={`${t("Preferred language")}: ${selectedLanguageLabel}`}
        >
          <img
            src={selectedLanguage.flagImage}
            alt=""
            aria-hidden="true"
            className="h-5 w-7 rounded-sm object-cover"
          />
          {inSettings && <span>{selectedLanguageLabel}</span>}
          {!inSettings && <ChevronDown className="h-3 w-3" />}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {languages.map((item) => (
          <DropdownMenuItem
            key={item.code}
            onClick={() => setLanguage(item.code)}
            className={cn("gap-2", language === item.code && "font-semibold text-primary")}
            aria-selected={language === item.code}
          >
            <img
              src={item.flagImage}
              alt=""
              aria-hidden="true"
              className="h-4 w-6 rounded-sm object-cover"
            />
            <span dir={item.code === "ar" ? "rtl" : "ltr"} lang={item.code === "ar" ? "ar-YE" : "en-US"}>
              {t(item.label)}
            </span>
            {language === item.code && <Check className="ml-auto h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
