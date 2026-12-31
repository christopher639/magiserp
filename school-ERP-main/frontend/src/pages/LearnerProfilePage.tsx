import { useOutletContext } from "react-router-dom";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { 
  User, 
  Calendar, 
  GraduationCap, 
  Home, 
  Phone, 
  Mail, 
  Briefcase,
  Heart,
  Shield,
  AlertCircle,
  Clock,
  Building2,
  UserCircle,
  MapPin,
  Users
} from "lucide-react";

import LearnerProfileHero from "@/components/LearnerProfileHero";
import { useLanguage } from "@/contexts/LanguageContext";

export default function LearnerProfilePage() {
  const { t: translatePage } = useLanguage();
  const { learnerDetails, schoolLogo } = useOutletContext<any>();

  return (
    <div className="min-h-full max-w-7xl mx-auto pb-8 px-1 sm:px-2">
      <LearnerProfileHero learnerDetails={learnerDetails} portalLogo={schoolLogo} />

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6">
        {/* Left Column - Personal Details */}
        <div className="lg:col-span-8 space-y-5">
          {/* Personal Information Section */}
          <section className="bg-card rounded-xl border shadow-sm overflow-hidden">
            <div className="bg-muted/50 px-5 sm:px-6 py-4 border-b">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <User className="h-4 w-4 text-primary" />

                {translatePage("Personal Information")}
              </h2>
            </div>
            <div className="p-5 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <DetailRow 
                  icon={<User className="h-4 w-4" />}
                  label={translatePage("Full Name")}
                  value={`${learnerDetails?.first_name} ${learnerDetails?.last_name}`}
                />
                <DetailRow 
                  icon={<Calendar className="h-4 w-4" />}
                  label={translatePage("Date of Birth")}
                  value={learnerDetails?.date_of_birth ? new Date(learnerDetails.date_of_birth).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : undefined}
                />
                <DetailRow 
                  icon={<UserCircle className="h-4 w-4" />}
                  label={translatePage("Gender")}
                  value={learnerDetails?.gender ? learnerDetails.gender.charAt(0).toUpperCase() + learnerDetails.gender.slice(1) : undefined}
                />
              </div>
            </div>
          </section>

          {/* Academic Information Section */}
          <section className="bg-card rounded-xl border shadow-sm overflow-hidden">
            <div className="bg-muted/50 px-5 sm:px-6 py-4 border-b">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <GraduationCap className="h-4 w-4 text-primary" />

                {translatePage("Academic Information")}
              </h2>
            </div>
            <div className="p-5 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <DetailRow 
                  icon={<span className="text-xs font-mono font-bold">#</span>}
                  label={translatePage("Admission Number")}
                  value={learnerDetails?.admission_number}
                  mono
                />
                <DetailRow 
                  icon={<Clock className="h-4 w-4" />}
                  label={translatePage("Enrollment Date")}
                  value={learnerDetails?.enrollment_date ? new Date(learnerDetails.enrollment_date).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }) : "N/A"}
                />
                <DetailRow 
                  icon={<GraduationCap className="h-4 w-4" />}
                  label={translatePage("Current Grade")}
                  value={learnerDetails?.current_grade?.name || "Not assigned"}
                />
                <DetailRow 
                  icon={<Users className="h-4 w-4" />}
                  label={translatePage("Stream")}
                  value={learnerDetails?.current_stream?.name || "Not assigned"}
                />
                <DetailRow 
                  icon={<Building2 className="h-4 w-4" />}
                  label={translatePage("Boarding Status")}
                  value={learnerDetails?.boarding_status === "boarder" ? "Boarder" : "Day Scholar"}
                />
                <DetailRow 
                  icon={<Home className="h-4 w-4" />}
                  label={translatePage("House")}
                  value={learnerDetails?.house?.name || "Not assigned"}
                />
              </div>
            </div>
          </section>

          {/* Medical Information Section */}
          <section className="bg-card rounded-xl border shadow-sm overflow-hidden">
            <div className="bg-muted/50 px-5 sm:px-6 py-4 border-b">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <Heart className="h-4 w-4 text-primary" />

                {translatePage("Health & Medical")}
              </h2>
            </div>
            <div className="p-5 sm:p-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-6">
                <DetailRow 
                  icon={<AlertCircle className="h-4 w-4" />}
                  label={translatePage("Allergies")}
                  value={learnerDetails?.allergies || "None reported"}
                />
                <DetailRow 
                  icon={<Heart className="h-4 w-4" />}
                  label={translatePage("Medical Information")}
                  value={learnerDetails?.medical_info || "None reported"}
                />
              </div>
            </div>
          </section>
        </div>

        {/* Right Column - Emergency & Parent Info */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-5 lg:self-start">
          {/* Emergency Contact Card */}
          <div className="bg-gradient-to-br from-rose-50 to-orange-50 dark:from-rose-950/30 dark:to-orange-950/30 rounded-xl border border-rose-200/50 dark:border-rose-800/30 overflow-hidden">
            <div className="px-5 py-4 border-b border-rose-200/50 dark:border-rose-800/30">
              <h2 className="font-semibold text-foreground flex items-center gap-2">
                <Shield className="h-4 w-4 text-rose-600 dark:text-rose-300" />

                {translatePage("Emergency Contact")}
              </h2>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-1">{translatePage("Contact Name")}</p>
                <p className="font-medium text-foreground">
                  {learnerDetails?.emergency_contact || "Not specified"}
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-1">{translatePage("Phone Number")}</p>
                <a 
                  href={`tel:${learnerDetails?.emergency_phone}`}
                  className="font-medium text-rose-600 hover:text-rose-700 dark:text-rose-300 dark:hover:text-rose-200 flex items-center gap-2"
                >
                  <Phone className="h-4 w-4" />
                  {learnerDetails?.emergency_phone || "Not specified"}
                </a>
              </div>
            </div>
          </div>

          {/* Parent/Guardian Card */}
          {learnerDetails?.parent && (
            <div className="bg-gradient-to-br from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 rounded-xl border border-blue-200/50 dark:border-blue-800/30 overflow-hidden">
              <div className="px-5 py-4 border-b border-blue-200/50 dark:border-blue-800/30">
                <h2 className="font-semibold text-foreground flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600 dark:text-blue-300" />

                  {translatePage("Parent / Guardian")}
                </h2>
              </div>
              <div className="p-5">
                {/* Parent Avatar & Name */}
                <div className="flex items-center gap-3 mb-4 pb-4 border-b border-blue-200/50 dark:border-blue-800/30">
                  <Avatar className="h-12 w-12 bg-blue-500/20">
                    <AvatarFallback className="bg-blue-500/20 text-blue-700 dark:text-blue-200 font-semibold">
                      {learnerDetails.parent.first_name?.[0]}{learnerDetails.parent.last_name?.[0]}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold text-foreground">
                      {learnerDetails.parent.first_name} {learnerDetails.parent.last_name}
                    </p>
                  </div>
                </div>
                
                <div className="space-y-3">
                  <a 
                    href={`tel:${learnerDetails.parent.phone}`}
                    className="flex items-center gap-3 text-sm text-foreground hover:text-blue-600 dark:hover:text-blue-300 transition-colors"
                  >
                    <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
                      <Phone className="h-4 w-4 text-blue-600 dark:text-blue-300" />
                    </div>
                    <span>{learnerDetails.parent.phone}</span>
                  </a>
                  
                  <a 
                    href={`mailto:${learnerDetails.parent.email}`}
                    className="flex items-center gap-3 text-sm text-foreground hover:text-blue-600 dark:hover:text-blue-300 transition-colors"
                  >
                    <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center">
                      <Mail className="h-4 w-4 text-blue-600 dark:text-blue-300" />
                    </div>
                    <span className="truncate">{learnerDetails.parent.email}</span>
                  </a>
                  
                  {learnerDetails.parent.address && (
                    <div className="flex items-start gap-3 text-sm text-foreground">
                      <div className="h-8 w-8 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0">
                        <MapPin className="h-4 w-4 text-blue-600 dark:text-blue-300" />
                      </div>
                      <span>{learnerDetails.parent.address}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Staff Child Badge */}
          {learnerDetails?.is_staff_child && (
            <div className="bg-gradient-to-br from-amber-50 to-yellow-50 dark:from-amber-950/30 dark:to-yellow-950/30 rounded-xl border border-amber-200/50 dark:border-amber-800/30 p-5">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-full bg-amber-500/20 flex items-center justify-center">
                  <Briefcase className="h-5 w-5 text-amber-600 dark:text-amber-300" />
                </div>
                <div>
                  <p className="font-medium text-foreground">{translatePage("Staff Child")}</p>
                  <p className="text-xs text-muted-foreground">{translatePage("Eligible for staff discount")}</p>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function DetailRow({ 
  icon, 
  label, 
  value, 
  capitalize = false, 
  mono = false 
}: { 
  icon: React.ReactNode;
  label: string; 
  value?: string | null; 
  capitalize?: boolean; 
  mono?: boolean;
}) {
  const { t: translatePage } = useLanguage();
  return (
    <div className="flex items-start gap-3">
      <div className="h-8 w-8 rounded-lg bg-muted flex items-center justify-center shrink-0 text-muted-foreground">
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
        <p className={`text-sm font-medium text-foreground ${capitalize ? "capitalize" : ""} ${mono ? "font-mono" : ""}`}>
          {value || "N/A"}
        </p>
      </div>
    </div>
  );
}
