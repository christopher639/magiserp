import { useTheme } from "next-themes";
import { Toaster as Sonner, toast } from "sonner";
import { useIsMobile } from "@/hooks/use-mobile";

type ToasterProps = React.ComponentProps<typeof Sonner>;

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme();
  const isMobile = useIsMobile();

  return (
    <Sonner
      theme={theme as ToasterProps["theme"]}
      className="toaster group"
      position={isMobile ? "bottom-center" : "top-right"}
      offset={isMobile ? 80 : undefined}
      toastOptions={{
        duration: 1800,
        classNames: {
          toast:
            "group toast group-[.toaster]:bg-emerald-50 group-[.toaster]:text-emerald-900 group-[.toaster]:border-emerald-200/80 group-[.toaster]:shadow-lg dark:group-[.toaster]:bg-emerald-950/60 dark:group-[.toaster]:text-emerald-100 dark:group-[.toaster]:border-emerald-500/40",
          description: "group-[.toast]:text-emerald-700 dark:group-[.toast]:text-emerald-200",
          actionButton: "group-[.toast]:bg-primary group-[.toast]:text-primary-foreground",
          cancelButton: "group-[.toast]:bg-muted group-[.toast]:text-muted-foreground",
          error:
            "group-[.toaster]:bg-amber-50 group-[.toaster]:text-amber-900 group-[.toaster]:border-amber-200/90 dark:group-[.toaster]:bg-amber-950/50 dark:group-[.toaster]:text-amber-100 dark:group-[.toaster]:border-amber-500/40",
        },
      }}
      {...props}
    />
  );
};

export { Toaster, toast };
