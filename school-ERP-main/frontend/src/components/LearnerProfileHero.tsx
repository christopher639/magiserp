import type { ReactNode } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Building2, GraduationCap, Home } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

function getStatusColor(status?: string) {
  switch (status?.toLowerCase()) {
    case "active":
      return "bg-emerald-500 text-white";
    case "inactive":
      return "bg-rose-500 text-white";
    case "transferred":
      return "bg-amber-500 text-white";
    default:
      return "bg-white/20 text-white";
  }
}

interface LearnerProfileHeroProps {
  learnerDetails: any;
  portalStyle?: boolean;
  portalLogo?: string;
  extraBadges?: ReactNode;
  extraDetails?: ReactNode;
  actions?: ReactNode;
  personalInfo?: ReactNode;
  summary?: ReactNode;
  navigation?: ReactNode;
}

export default function LearnerProfileHero({
  learnerDetails,
  portalStyle = false,
  portalLogo,
  extraBadges,
  extraDetails,
  actions,
  personalInfo,
  summary,
  navigation,
}: LearnerProfileHeroProps) {
  const { t } = useLanguage();
  const fullName = `${learnerDetails?.first_name || ""} ${learnerDetails?.last_name || ""}`.trim() || "Learner";

  return (
    <div className="relative mb-5 overflow-hidden rounded-xl bg-sidebar p-4 text-white sm:p-5 md:p-6">
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-0 left-0 w-40 h-40 bg-white rounded-full -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-60 h-60 bg-white rounded-full translate-x-1/3 translate-y-1/3" />
        <div className="absolute top-1/2 right-1/4 w-20 h-20 bg-white rounded-full" />
      </div>

      <div className="relative flex min-w-0 flex-col gap-5">
        {portalLogo && (
          <div dir="ltr" className="text-center">
            <p className="whitespace-nowrap text-[10px] font-bold tracking-wide text-white sm:text-xs md:text-sm">
              MAGIS SCHOOL STUDENT PORTAL
            </p>
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-center">
          <div
            className={portalLogo
              ? "grid min-w-0 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 lg:flex-1"
              : "flex min-w-0 items-start gap-3 sm:gap-4 lg:flex-1 lg:items-center"}
          >
            <div className="flex shrink-0 flex-col items-center gap-2">
              <Avatar className="h-16 w-16 ring-4 ring-white/30 shadow-xl sm:h-20 sm:w-20 md:h-24 md:w-24">
                {learnerDetails?.photo_url ? (
                  <AvatarImage src={learnerDetails.photo_url} alt={fullName} className="object-cover" />
                ) : (
                  <AvatarFallback className="text-2xl md:text-4xl bg-white/20 text-white font-bold backdrop-blur-sm">
                    {fullName
                      .split(" ")
                      .map((part) => part?.[0])
                      .filter(Boolean)
                      .slice(0, 2)
                      .join("")}
                  </AvatarFallback>
                )}
              </Avatar>
              {learnerDetails?.status && (
                <Badge className={`${getStatusColor(learnerDetails.status)} shadow-lg text-xs px-3`}>
                  {learnerDetails.status}
                </Badge>
              )}
            </div>

            <div className={`min-w-0 text-white ${portalLogo ? "text-center" : "flex-1 text-start"}`}>
              <h1 className="mb-1 break-words text-base font-bold leading-tight sm:text-lg md:text-2xl">{fullName}</h1>
              {learnerDetails?.admission_number && (
                <p className="mb-2 break-all font-mono text-xs text-white/80 sm:mb-3 sm:text-sm">#{learnerDetails.admission_number}</p>
              )}

              <div className={`flex flex-wrap gap-1.5 sm:gap-2 ${portalLogo ? "justify-center" : "justify-start"}`}>
                {learnerDetails?.academic_stage && (
                  <Badge className="border-white/30 bg-white/20 text-white backdrop-blur-sm">

                    {t("Stage:")} {learnerDetails.academic_stage}
                  </Badge>
                )}
                <Badge
                  className={portalStyle
                    ? "border-transparent bg-transparent text-white shadow-none"
                    : "bg-white/20 text-white border-white/30 backdrop-blur-sm"}
                >
                  <GraduationCap className="h-3.5 w-3.5 mr-1.5" />
                  {learnerDetails?.current_grade?.name || "N/A"}
                  {learnerDetails?.current_stream?.name ? ` • ${learnerDetails?.current_stream?.name}` : ""}
                </Badge>
                {learnerDetails?.house?.name && (
                  <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm">
                    <Home className="h-3.5 w-3.5 mr-1.5" />
                    {learnerDetails.house.name}
                  </Badge>
                )}
                {learnerDetails?.boarding_status && (
                  <Badge
                    className={portalStyle
                      ? "border-transparent bg-transparent text-white shadow-none"
                      : "bg-white/20 text-white border-white/30 backdrop-blur-sm"}
                  >
                    <Building2 className="h-3.5 w-3.5 mr-1.5" />
                    {learnerDetails.boarding_status === "boarder" ? "Boarder" : "Day Scholar"}
                  </Badge>
                )}
                {extraBadges}
              </div>
              {extraDetails}
            </div>
            {portalLogo && (
              <img
                src={portalLogo}
                alt="MAGIS SCHOOL"
                className="h-16 w-16 justify-self-end rounded-b-2xl object-contain sm:h-20 sm:w-20 md:h-24 md:w-24"
              />
            )}
          </div>
          {actions && (
            <div className="flex w-full shrink-0 flex-wrap items-center justify-start gap-2 lg:w-auto lg:justify-end">
              {actions}
            </div>
          )}
        </div>
        {(personalInfo || summary) && (
          <div className="grid gap-3 border-t border-white/20 pt-3 xl:grid-cols-2">
            {personalInfo && (
              <section className="min-w-0">
                <h2 className="mb-1 text-[10px] font-semibold text-white/70">{t("Personal information")}</h2>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">{personalInfo}</div>
              </section>
            )}
            {summary && (
              <section className="min-w-0">
                <div className="grid grid-cols-2 gap-x-3 gap-y-1 sm:grid-cols-4">{summary}</div>
              </section>
            )}
          </div>
        )}
        {navigation && (
          <div className="relative -mx-4 -mb-4 overflow-x-auto border-t border-white/20 px-4 py-2 sm:-mx-5 sm:px-5 md:-mx-6 md:px-6">
            {navigation}
          </div>
        )}
      </div>
    </div>
  );
}
