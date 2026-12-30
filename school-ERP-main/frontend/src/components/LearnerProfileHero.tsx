import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Building2, GraduationCap, Home } from "lucide-react";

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

export default function LearnerProfileHero({ learnerDetails }: { learnerDetails: any }) {
  const fullName = `${learnerDetails?.first_name || ""} ${learnerDetails?.last_name || ""}`.trim() || "Learner";

  return (
    <div className="relative overflow-hidden rounded-xl bg-sidebar text-white p-4 sm:p-5 md:p-6 mb-5">
      <div className="absolute inset-0 opacity-10">
        <div className="absolute top-0 left-0 w-40 h-40 bg-white rounded-full -translate-x-1/2 -translate-y-1/2" />
        <div className="absolute bottom-0 right-0 w-60 h-60 bg-white rounded-full translate-x-1/3 translate-y-1/3" />
        <div className="absolute top-1/2 right-1/4 w-20 h-20 bg-white rounded-full" />
      </div>

      <div className="relative flex flex-row items-center gap-4 flex-nowrap">
        <div className="relative flex-shrink-0">
          <Avatar className="h-24 w-24 sm:h-28 sm:w-28 ring-4 ring-white/30 shadow-xl">
            {learnerDetails?.photo_url ? (
              <AvatarImage src={learnerDetails.photo_url} alt={fullName} className="object-cover" />
            ) : (
              <AvatarFallback className="text-3xl md:text-4xl bg-white/20 text-white font-bold backdrop-blur-sm">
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
            <Badge className={`absolute -bottom-2 left-1/2 -translate-x-1/2 ${getStatusColor(learnerDetails.status)} shadow-lg text-xs px-3`}>
              {learnerDetails.status}
            </Badge>
          )}
        </div>

        <div className="min-w-0 flex-1 text-center md:text-left text-white">
          <h1 className="text-lg sm:text-xl md:text-2xl font-bold leading-tight break-words mb-1">{fullName}</h1>
          {learnerDetails?.admission_number && (
            <p className="text-white/80 font-mono text-sm mb-3">#{learnerDetails.admission_number}</p>
          )}

          <div className="flex flex-wrap justify-center md:justify-start gap-2">
            <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm">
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
              <Badge className="bg-white/20 text-white border-white/30 backdrop-blur-sm">
                <Building2 className="h-3.5 w-3.5 mr-1.5" />
                {learnerDetails.boarding_status === "boarder" ? "Boarder" : "Day Scholar"}
              </Badge>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
