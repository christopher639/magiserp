import { useLocation } from "react-router-dom";
import { useEffect } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

const NotFound = () => {
  const { t: translatePage } = useLanguage();
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-muted-foreground">{translatePage("Oops! Page not found")}</p>
        <a href="/" className="text-foreground underline hover:text-foreground/90 font-medium">

          {translatePage("Return to Home")}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
