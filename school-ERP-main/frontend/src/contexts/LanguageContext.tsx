import { createContext, useContext, useEffect, useState } from "react";
import { translate } from "@/i18n/translations";

export type Language = "en" | "ar";

const LANGUAGE_STORAGE_KEY = "preferred_language";

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: (text: string) => string;
}

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

function getStoredLanguage(): Language {
  return localStorage.getItem(LANGUAGE_STORAGE_KEY) === "ar" ? "ar" : "en";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getStoredLanguage);

  const setLanguage = (nextLanguage: Language) => {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, nextLanguage);
    setLanguageState(nextLanguage);
  };

  useEffect(() => {
    const applyLanguage = (nextLanguage: Language) => {
      document.documentElement.lang = nextLanguage === "ar" ? "ar-YE" : "en-US";
      document.documentElement.dir = nextLanguage === "ar" ? "rtl" : "ltr";
    };

    applyLanguage(language);

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LANGUAGE_STORAGE_KEY) {
        setLanguageState(event.newValue === "ar" ? "ar" : "en");
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [language]);

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t: (text) => translate(text, language) }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return context;
}
