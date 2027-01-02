import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Search, Plus, Filter, Download, Eye, Edit, MoreVertical, X, ChevronDown, Loader2, UserCircle, ArrowUp, AlertCircle } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { PromoteLearnerDialog } from "@/components/PromoteLearnerDialog";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { EditLearnerDialog } from "@/components/EditLearnerDialog";
import { ExportLearnersDialog } from "@/components/ExportLearnersDialog";
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useLearners } from "@/hooks/useLearners";
import { Skeleton } from "@/components/ui/skeleton";
import { useQueryClient } from "@tanstack/react-query";
import { prefetchLearnerDetail } from "@/hooks/useLearnerDetail";
import { formatCurrencyCompact } from "@/lib/currency";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { SCHOOL_LOGO } from "@/constants/school";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { useIsMobile } from "@/hooks/use-mobile";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LearnerQuickViewDialog } from "@/components/LearnerQuickViewDialog";
import { useLanguage } from "@/contexts/LanguageContext";

// Avatar color utilities for learners
const avatarColors = [
  "bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", 
  "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-teal-500",
  "bg-orange-500", "bg-cyan-500", "bg-rose-500", "bg-emerald-500"
];

const getAvatarColor = (firstName: string, lastName: string) => {
  const combined = `${firstName}${lastName}`;
  const index = combined.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % avatarColors.length;
  return avatarColors[index];
};

const getInitials = (firstName: string, lastName: string) => {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
};

const Learners = () => {
  const { t: translatePage } = useLanguage();
  const isMobile = useIsMobile();
  const { schoolInfo } = useSchoolInfo();
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [selectedLearner, setSelectedLearner] = useState<any>(null);
  const [selectedGrade, setSelectedGrade] = useState("");
  const [selectedStream, setSelectedStream] = useState("");
  const [selectedStatus, setSelectedStatus] = useState("all");

  const [searchQuery, setSearchQuery] = useState("");
  const [savedViews, setSavedViews] = useState<Array<{ id: string; name: string; gradeId: string; streamId: string; query: string }>>([]);
  const [selectedSavedView, setSelectedSavedView] = useState<string>("");
  const [showFilters, setShowFilters] = useState(false);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const [previewLearner, setPreviewLearner] = useState<any>(null);
  const [profileModalLearnerId, setProfileModalLearnerId] = useState<string | null>(null);
  const [showImportInput, setShowImportInput] = useState(false);
  const [importApplicationNumber, setImportApplicationNumber] = useState("");
  const [pageSize, setPageSize] = useState(50);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedLearnerIds, setSelectedLearnerIds] = useState<string[]>([]);
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  // When searching, include learners of ALL statuses (active and inactive)
  // so an admin can always find a learner by name/admission number regardless of status.
  const effectiveStatus = searchQuery.trim() ? "all" : selectedStatus;
  const { learners, loading, error, fetchLearners } = useLearners(selectedGrade, selectedStream, effectiveStatus);
  const { grades } = useGrades();
  const { streams } = useStreams();
  
  const hasActiveFilters = selectedGrade || selectedStream || selectedStatus !== "all";

  const clearFilters = () => {
    setSelectedGrade("");
    setSelectedStream("");
    setSelectedStatus("all");
    setSearchQuery("");
    setSelectedSavedView("");
  };


  // Filter streams based on selected grade
  const currentGradeName = grades.find((g) => g.id === selectedGrade)?.name;

  const filteredStreams = selectedGrade
    ? streams.filter((stream) => stream.grade_id === selectedGrade)
    : streams;

  // Filter learners by search query (name, admission number, or parent phone)
  const filteredLearners = learners.filter((learner: any) => {
    const fullName = `${learner.first_name} ${learner.last_name}`.toLowerCase();
    const admissionNumber = learner.admission_number?.toLowerCase() || "";
    const parentPhone = learner.parent?.phone?.toLowerCase() || "";
    const query = searchQuery.toLowerCase();
    return fullName.includes(query) || admissionNumber.includes(query) || parentPhone.includes(query);
  });

  // Pagination
  const totalLearners = filteredLearners.length;
  const totalPages = pageSize === -1 ? 1 : Math.ceil(totalLearners / pageSize);
  const paginatedLearners = pageSize === -1
    ? filteredLearners
    : filteredLearners.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  // Reset page and selection when filters change
  useEffect(() => {
    setCurrentPage(1);
    setSelectedLearnerIds([]);
  }, [searchQuery, selectedGrade, selectedStream, selectedStatus, pageSize]);

  const allFilteredSelected =
    filteredLearners.length > 0 &&
    filteredLearners.every((l: any) => selectedLearnerIds.includes(l.id));

  const handleSelectAllFiltered = (checked: boolean) => {
    setSelectedLearnerIds(checked ? filteredLearners.map((l: any) => l.id) : []);
  };

  const handleSelectOne = (learnerId: string, checked: boolean) => {
    setSelectedLearnerIds((prev) =>
      checked ? [...prev, learnerId] : prev.filter((id) => id !== learnerId)
    );
  };

  const handleLearnerClick = async (learnerId: string) => {
    setNavigatingTo(learnerId);
    try {
      await prefetchLearnerDetail(learnerId, queryClient);
    } catch {
      /* ignore prefetch failure, navigate anyway */
    } finally {
      setNavigatingTo(null);
      navigate(`/learners/${learnerId}`);
    }
  };

  const openLearnerProfileModal = (learnerId: string) => {
    setProfileModalLearnerId(learnerId);
  };

  const closeLearnerProfileModal = () => {
    setProfileModalLearnerId(null);
  };


  useEffect(() => {
    const gradeParam = searchParams.get("grade") || "";
    setSelectedGrade((prev) => {
      if (gradeParam) {
        return prev === gradeParam ? prev : gradeParam;
      }
      return prev ? "" : prev;
    });
  }, [searchParams]);

  const tableCard = (
    <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {selectedLearnerIds.length > 0 && (
        <CardHeader className="shrink-0 py-3 px-4">
          <div className="flex items-center justify-end">
            <Button
              size="sm"
              className="gap-1 h-7 text-xs"
              onClick={() => setPromoteDialogOpen(true)}
            >
              <ArrowUp className="h-3.5 w-3.5" />
              {translatePage("Promote Selected (")}{selectedLearnerIds.length})
            </Button>
          </div>
        </CardHeader>
      )}
      <CardContent className="flex-1 min-h-0 overflow-hidden p-0">
        {loading ? (
          <div className="space-y-2 p-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        ) : error && learners.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center" role="alert">
            <AlertCircle className="h-10 w-10 text-destructive/60" />
            <p className="text-sm font-medium">{translatePage("Unable to load learners")}</p>
            <p className="text-sm text-muted-foreground">
              {translatePage("Check that the backend API is running, then try again.")}
            </p>
            <Button size="sm" variant="outline" onClick={() => fetchLearners()}>
              {translatePage("Retry")}
            </Button>
          </div>
        ) : filteredLearners.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-muted-foreground mb-4">{translatePage("No learners found")}</p>
            <Button onClick={() => navigate("/learners/add")}>
              <Plus className="h-4 w-4 mr-2" />

              {translatePage("Add First Learner")}
            </Button>
          </div>
        ) : (
          <>
            <div className="h-full overflow-auto pr-2 scrollbar-visible relative">
              {/* School logo watermark */}
              {schoolInfo?.logo_url && (
                <div
                  className="pointer-events-none sticky top-1/2 left-0 right-0 z-0 flex items-center justify-center -translate-y-1/2 h-0"
                  aria-hidden="true"
                >
                  <img
                    src={schoolInfo.logo_url}
                    alt=""
                    className="w-[320px] max-w-[40vw] opacity-[0.06] select-none"
                    draggable={false}
                  />
                </div>
              )}
              <div className="min-w-0 sm:min-w-[660px]">
                <table className="w-full table-fixed text-sm sm:table-auto">
                <thead className="border-b border-border bg-muted/50 sticky top-0 z-10">
                <tr className="text-left font-medium text-muted-foreground">
                  <th className="w-8 px-1 py-2 sm:w-10 sm:px-2.5">
                    <Checkbox
                      checked={allFilteredSelected}
                      onCheckedChange={(checked) => handleSelectAllFiltered(checked as boolean)}
                      aria-label={translatePage("Select all learners")}
                    />
                  </th>
                  <th className="w-[68px] px-1 py-2 text-xs sm:w-[110px] sm:px-2.5 sm:text-sm">{translatePage("Adm No.")}</th>
                  <th className="w-9 px-1 py-2 text-xs sm:w-10 sm:px-2.5 sm:text-sm">{translatePage("Photo")}</th>
                  <th className="px-1 py-2 sm:px-2.5">{translatePage("Name")}</th>
                  <th className="px-3 py-2 hidden lg:table-cell">{translatePage("Gender")}</th>
                  <th className="px-3 py-2 hidden md:table-cell">{translatePage("Grade")}</th>
                  <th className="px-3 py-2 hidden md:table-cell">{translatePage("Stream")}</th>
                  <th className="w-[62px] px-1 py-2 text-xs sm:w-[110px] sm:px-2.5 sm:text-sm">{translatePage("Status")}</th>
                  <th className="px-3 py-2 hidden xl:table-cell">{translatePage("Boarding")}</th>
                  <th className="w-[62px] px-1 py-2 text-right text-xs sm:w-20 sm:px-2.5 sm:text-sm">{translatePage("Profile")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {paginatedLearners.map((learner) => (
                  <tr
                    key={learner.id}
                    className={`hover:bg-muted/50 transition-colors ${navigatingTo === learner.id ? "opacity-50" : ""}`}
                  >
                    <td className="px-1 py-1.5 sm:px-2.5" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={selectedLearnerIds.includes(learner.id)}
                        onCheckedChange={(checked) => handleSelectOne(learner.id, checked as boolean)}
                        aria-label={`Select ${learner.first_name} ${learner.last_name}`}
                      />
                    </td>
                    <td className="px-1 py-1.5 sm:px-2.5">
                      <span className="block truncate font-medium text-foreground text-xs sm:text-sm">
                        {learner.admission_number}
                      </span>
                    </td>
                    <td className="px-1 py-1.5 sm:px-2.5">
                      {navigatingTo === learner.id ? (
                        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
                      ) : learner.photo_url ? (
                        <img
                          src={learner.photo_url}
                          alt={`${learner.first_name} ${learner.last_name}`}
                          className="h-7 w-7 rounded-full object-cover"
                        />
                      ) : (
                        <div className={`h-7 w-7 rounded-full flex items-center justify-center text-white text-xs font-bold ${getAvatarColor(learner.first_name, learner.last_name)}`}>
                          {getInitials(learner.first_name, learner.last_name)}
                        </div>
                      )}
                    </td>
                    <td className="min-w-0 px-1 py-1.5 sm:px-2.5">
                      <span className="block truncate font-medium text-foreground text-xs sm:text-sm">
                        {learner.first_name} {learner.last_name}
                      </span>
                    </td>
                    <td className="px-3 py-1.5 hidden lg:table-cell">
                      <span className="text-muted-foreground capitalize text-sm">{learner.gender || "N/A"}</span>
                    </td>
                    <td className="px-3 py-1.5 hidden md:table-cell">
                      <Badge variant="outline" className="text-xs">{learner.grades?.name || "N/A"}</Badge>
                    </td>
                    <td className="px-3 py-1.5 hidden md:table-cell">
                      <Badge variant="secondary" className="text-xs">{learner.streams?.name || "N/A"}</Badge>
                    </td>
                    <td className="px-1 py-1.5 sm:px-2.5">
                      <Badge
                        variant={learner.status === "active" ? "secondary" : "outline"}
                        className={cn(
                          "capitalize text-xs",
                          learner.status === "active"
                            ? "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                            : "text-destructive border-destructive/30 bg-destructive/10"
                        )}
                      >
                        {learner.status || "active"}
                      </Badge>
                    </td>
                    <td className="px-3 py-1.5 hidden xl:table-cell">
                      <span className="text-muted-foreground capitalize text-sm">{learner.boarding_status || "day"}</span>
                    </td>
                    <td className="px-1 py-1.5 text-right sm:px-2.5">
                      <div className="hidden lg:flex items-center justify-end gap-1">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLearnerClick(learner.id);
                          }}
                        >

                          {translatePage("Profile")}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 px-2 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLearner(learner);
                            setIsEditDialogOpen(true);
                          }}
                        >
                          <Edit className="mr-1 h-3.5 w-3.5" />

                          {translatePage("Edit")}
                        </Button>
                      </div>
                      <div className="sm:hidden">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2 text-xs"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleLearnerClick(learner.id);
                          }}
                        >

                          {translatePage("Profile")}
                        </Button>
                      </div>
                      <div className="hidden sm:block lg:hidden">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={(e) => {
                                e.stopPropagation();
                                handleLearnerClick(learner.id);
                              }}>
                                <Eye className="mr-2 h-4 w-4" />

                                {translatePage("View Details")}
                              </DropdownMenuItem>
                            <DropdownMenuItem onClick={(e) => {
                              e.stopPropagation();
                              setSelectedLearner(learner);
                              setIsEditDialogOpen(true);
                            }}>
                              <Edit className="mr-2 h-4 w-4" />

                              {translatePage("Edit Learner")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                ))}
                </tbody>
                </table>
              </div>
            </div>
            {pageSize !== -1 && totalPages > 1 && (
              <div className="flex items-center justify-between px-4 py-2 border-t border-border bg-muted/30 shrink-0">
                <span className="text-xs text-muted-foreground">

                  {translatePage("Showing")} {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalLearners)}  {translatePage("of")} {totalLearners}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={currentPage === 1}
                    onClick={() => setCurrentPage((p) => p - 1)}
                  >

                    {translatePage("Previous")}
                  </Button>
                  {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                    let page: number;
                    if (totalPages <= 5) {
                      page = i + 1;
                    } else if (currentPage <= 3) {
                      page = i + 1;
                    } else if (currentPage >= totalPages - 2) {
                      page = totalPages - 4 + i;
                    } else {
                      page = currentPage - 2 + i;
                    }
                    return (
                      <Button
                        key={page}
                        variant={page === currentPage ? "default" : "outline"}
                        size="sm"
                        className="h-7 w-7 text-xs p-0"
                        onClick={() => setCurrentPage(page)}
                      >
                        {page}
                      </Button>
                    );
                  })}
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs"
                    disabled={currentPage === totalPages}
                    onClick={() => setCurrentPage((p) => p + 1)}
                  >

                    {translatePage("Next")}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );

  const toLabel = (key: string) =>
    key
      .replace(/_/g, " ")
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const excludedDetailKeys = new Set([
    "id",
    "user_id",
    "created_at",
    "updated_at",
    "deleted_at",
    "current_grade_id",
    "current_stream_id",
    "parent_id",
    "house_id",
    "transport_route_id",
    "photo_url",
  ]);

  const extraDetails = previewLearner
    ? Object.entries(previewLearner)
        .filter(([key, value]) => {
          if (excludedDetailKeys.has(key)) return false;
          if (value === null || value === undefined) return false;
          if (typeof value === "object") return false;
          if (typeof value === "string" && value.trim() === "") return false;
          return true;
        })
        .map(([key, value]) => ({
          key,
          label: toLabel(key),
          value: String(value),
        }))
    : [];

  const previewCard = (
    <Card className="h-full flex flex-col min-h-0">
      <CardHeader className="py-3 px-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">{translatePage("Learner Preview")}</CardTitle>
          {previewLearner && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setPreviewLearner(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1 min-h-0">
        <ScrollArea className="h-full scrollbar-visible" alwaysVisible>
          <div className="space-y-3 px-4 pb-4">
            {previewLearner ? (
              <>
                <div className="flex items-center gap-3">
                  {previewLearner.photo_url ? (
                    <img
                      src={previewLearner.photo_url}
                      alt={`${previewLearner.first_name} ${previewLearner.last_name}`}
                      className="h-12 w-12 rounded-full object-cover"
                    />
                  ) : (
                    <div className={`h-12 w-12 rounded-full flex items-center justify-center text-white text-sm font-bold ${getAvatarColor(previewLearner.first_name, previewLearner.last_name)}`}>
                      {getInitials(previewLearner.first_name, previewLearner.last_name)}
                    </div>
                  )}
                  <div>
                    <p className="font-semibold">{previewLearner.first_name} {previewLearner.last_name}</p>
                    <p className="text-xs text-muted-foreground">{previewLearner.admission_number}</p>
                  </div>
                </div>
                <div className="grid gap-2 text-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Grade")}</span>
                    <Badge variant="outline">{previewLearner.grades?.name || "N/A"}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Stream")}</span>
                    <Badge variant="secondary">{previewLearner.streams?.name || "N/A"}</Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Status")}</span>
                    <Badge
                      variant={previewLearner.status === "active" ? "secondary" : "outline"}
                      className={cn(
                        "capitalize",
                        previewLearner.status === "active"
                          ? "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                          : "text-destructive border-destructive/30 bg-destructive/10"
                      )}
                    >
                      {previewLearner.status || "active"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Boarding")}</span>
                    <span className="text-sm capitalize">{previewLearner.boarding_status || "day"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Gender")}</span>
                    <span className="text-sm capitalize">{previewLearner.gender || "N/A"}</span>
                  </div>
                </div>

                <div className="border-t pt-3 space-y-2 text-sm">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{translatePage("Identifiers")}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Admission No.")}</span>
                    <span className="text-sm font-mono">{previewLearner.admission_number || "N/A"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Assessment No.")}</span>
                    <span className="text-sm font-mono">{previewLearner.assessment_number || "N/A"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Birth Cert No.")}</span>
                    <span className="text-sm font-mono">{previewLearner.birth_certificate_number || "N/A"}</span>
                  </div>
                </div>

                <div className="border-t pt-3 space-y-2 text-sm">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{translatePage("Parent / Guardian")}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Name")}</span>
                    <span className="text-sm">
                      {previewLearner.parent?.first_name
                        ? `${previewLearner.parent.first_name} ${previewLearner.parent.last_name || ""}`.trim()
                        : "N/A"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Phone")}</span>
                    <span className="text-sm">{previewLearner.parent?.phone || "N/A"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Email")}</span>
                    <span className="text-sm">{previewLearner.parent?.email || "N/A"}</span>
                  </div>
                </div>

                <div className="border-t pt-3 space-y-2 text-sm">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{translatePage("School Info")}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("House")}</span>
                    <span className="text-sm">{previewLearner.house?.name || "N/A"}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">{translatePage("Transport")}</span>
                    <span className="text-sm">{previewLearner.transport_route?.name || "N/A"}</span>
                  </div>
                  {previewLearner.transport_route?.fee_amount !== undefined && previewLearner.transport_route?.fee_amount !== null && (
                    <div className="flex items-center justify-between">
                      <span className="text-muted-foreground">{translatePage("Transport Fee")}</span>
                      <span className="text-sm">{formatCurrencyCompact(Number(previewLearner.transport_route.fee_amount))}</span>
                    </div>
                  )}
                </div>

                <div className="border-t pt-3 space-y-2 text-sm">
                  <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{translatePage("More Details")}</p>
                  <div className="grid gap-2">
                    {extraDetails.map((detail) => (
                      <div key={detail.key} className="flex items-center justify-between gap-3">
                        <span className="text-muted-foreground">{detail.label}</span>
                        <span className="text-sm text-right">{detail.value}</span>
                      </div>
                    ))}
                  </div>
                </div>

                  <div className="flex gap-2 pt-2">
                    <Button
                      size="sm"
                      onClick={() => handleLearnerClick(previewLearner.id)}
                    >

                      {translatePage("Open Profile")}
                    </Button>
                  </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">

                {translatePage("Select a learner to preview details.")}
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );

  useEffect(() => {
    const raw = localStorage.getItem("admin:learners:savedViews");
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          setSavedViews(parsed);
        }
      } catch {
        setSavedViews([]);
      }
    }
  }, []);

  useEffect(() => {
    const onAddLearner = () => navigate("/learners/add");
    const onExportLearners = () => setIsExportDialogOpen(true);
    window.addEventListener("admin:add-learner", onAddLearner as EventListener);
    window.addEventListener("admin:export-learners", onExportLearners as EventListener);
    return () => {
      window.removeEventListener("admin:add-learner", onAddLearner as EventListener);
      window.removeEventListener("admin:export-learners", onExportLearners as EventListener);
    };
  }, [navigate]);

  const persistViews = (views: Array<{ id: string; name: string; gradeId: string; streamId: string; query: string }>) => {
    setSavedViews(views);
    localStorage.setItem("admin:learners:savedViews", JSON.stringify(views));
  };

  const saveCurrentView = () => {
    const name = window.prompt("Name this view");
    if (!name) return;
    const newView = {
      id: `${Date.now()}`,
      name,
      gradeId: selectedGrade,
      streamId: selectedStream,
      query: searchQuery,
    };
    persistViews([newView, ...savedViews]);
    setSelectedSavedView(newView.id);
  };

  const applySavedView = (viewId: string) => {
    const view = savedViews.find((v) => v.id === viewId);
    if (!view) return;
    setSelectedGrade(view.gradeId);
    setSelectedStream(view.streamId);
    setSearchQuery(view.query);
    setSelectedSavedView(view.id);
  };

  const deleteSavedView = () => {
    const view = savedViews.find((v) => v.id === selectedSavedView);
    if (!view) return;
    const next = savedViews.filter((v) => v.id !== selectedSavedView);
    persistViews(next);
    setSelectedSavedView("");
  };

  const handleImportLearner = () => {
    const applicationNo = importApplicationNumber.trim();
    if (!applicationNo) {
      toast({
        title: translatePage("Application number required"),
        description: translatePage("Enter an application number to import learner details."),
        variant: "destructive",
      });
      return;
    }
    navigate(`/learners/add?application=${encodeURIComponent(applicationNo)}`);
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col h-full min-h-0 space-y-0 lg:-my-4">
        {/* Header with Search and Filter inline */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <img
              src={schoolInfo?.logo_url || SCHOOL_LOGO}
              alt={translatePage("School Logo")}
              className="hidden h-24 w-24 shrink-0 object-contain lg:block"
            />
            <div className="min-w-0">
              <div role="heading" aria-level={1} className="whitespace-nowrap text-base font-semibold sm:text-lg">
                {translatePage("All Learners (")}{filteredLearners.length})
              </div>
              {selectedGrade && (
                <p className="truncate text-sm text-muted-foreground">
                  {translatePage("Showing learners for")} {currentGradeName || selectedGrade}
                </p>
              )}
            </div>
          </div>
          
          {/* Search, Filter, and Add Button Row */}
          <div className="flex flex-wrap items-center gap-2 flex-1 lg:max-w-3xl">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="whitespace-nowrap text-xs text-muted-foreground">{translatePage("Show:")}</span>
              <Select value={String(pageSize)} onValueChange={(v) => setPageSize(Number(v))}>
                <SelectTrigger className="h-9 w-[76px] text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="25">25</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="-1">{translatePage("All")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input 
                placeholder={translatePage("Search learners...")}
                className="pl-9"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <Button 
              variant={showFilters || hasActiveFilters ? "default" : "outline"} 
              size="sm" 
              className="gap-1 shrink-0"
              onClick={() => setShowFilters(!showFilters)}
            >
              <Filter className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Filters")}</span>
              {hasActiveFilters && (
                <Badge variant="secondary" className="ml-1 h-5 w-5 p-0 text-xs flex items-center justify-center rounded-full">
                  {(selectedGrade ? 1 : 0) + (selectedStream ? 1 : 0) + (selectedStatus !== "all" ? 1 : 0)}
                </Badge>
              )}
              <ChevronDown className={`h-4 w-4 transition-transform ${showFilters ? 'rotate-180' : ''}`} />
            </Button>
            <Button className="gap-1 shrink-0" size="sm" onClick={() => navigate("/learners/add")}>
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Add Learner")}</span>
            </Button>
            <Button
              variant={showImportInput ? "default" : "outline"}
              className="gap-1 shrink-0"
              size="sm"
              onClick={() => setShowImportInput((prev) => !prev)}
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Import Learner")}</span>
            </Button>
            {showImportInput && (
              <div className="flex items-center gap-2 grow sm:grow-0">
                <Input
                  value={importApplicationNumber}
                  onChange={(e) => setImportApplicationNumber(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleImportLearner();
                    }
                  }}
                  placeholder={translatePage("Application no.")}
                  className="h-9 w-full sm:w-[200px]"
                />
                <Button size="sm" onClick={handleImportLearner} className="shrink-0">

                  {translatePage("Open")}
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* Collapsible Filters */}
        <Collapsible open={showFilters} onOpenChange={setShowFilters}>
          <CollapsibleContent className="shrink-0">
            <Card className="border-dashed">
              <CardContent className="p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <Select value={selectedSavedView || undefined} onValueChange={(value) => applySavedView(value)}>
                    <SelectTrigger className="w-[180px]">
                      <SelectValue placeholder={translatePage("Saved views")} />
                    </SelectTrigger>
                    <SelectContent>
                      {savedViews.length === 0 ? (
                        <SelectItem value="none" disabled>

                          {translatePage("No saved views")}
                        </SelectItem>
                      ) : (
                        savedViews.map((view) => (
                          <SelectItem key={view.id} value={view.id}>
                            {view.name}
                          </SelectItem>
                        ))
                      )}
                    </SelectContent>
                  </Select>
                  <Select value={selectedGrade || undefined} onValueChange={(value) => setSelectedGrade(value || "")}>
                    <SelectTrigger className="w-[160px]">
                      <SelectValue placeholder={translatePage("All Grades")} />
                    </SelectTrigger>
                    <SelectContent>
                      {grades.map((grade) => (
                        <SelectItem key={grade.id} value={grade.id}>
                          {grade.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedStream || undefined} onValueChange={(value) => setSelectedStream(value || "")}>
                    <SelectTrigger className="w-[160px]">
                      <SelectValue placeholder={translatePage("All Streams")} />
                    </SelectTrigger>
                    <SelectContent>
                      {filteredStreams.map((stream) => (
                        <SelectItem key={stream.id} value={stream.id}>
                          {stream.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={selectedStatus} onValueChange={(value) => setSelectedStatus(value)}>
                    <SelectTrigger className="w-[160px]">
                      <SelectValue placeholder={translatePage("Status")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="active">{translatePage("Active")}</SelectItem>
                      <SelectItem value="inactive">{translatePage("Inactive")}</SelectItem>
                      <SelectItem value="all">{translatePage("All Statuses")}</SelectItem>
                    </SelectContent>
                  </Select>
                  <Button variant="outline" size="sm" className="gap-1" onClick={() => setIsExportDialogOpen(true)}>
                    <Download className="h-4 w-4" />

                    {translatePage("Export")}
                  </Button>
                  <Button variant="outline" size="sm" className="gap-1" onClick={saveCurrentView}>

                    {translatePage("Save View")}
                  </Button>
                  {selectedSavedView && (
                    <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground" onClick={deleteSavedView}>
                      <X className="h-4 w-4" />

                      {translatePage("Delete View")}
                    </Button>
                  )}
                  {hasActiveFilters && (
                    <Button variant="ghost" size="sm" className="gap-1 text-muted-foreground" onClick={clearFilters}>
                      <X className="h-4 w-4" />

                      {translatePage("Clear")}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>

        {/* Learners Table */}
        {tableCard}
      </div>

      <EditLearnerDialog 
        open={isEditDialogOpen} 
        onOpenChange={setIsEditDialogOpen}
        learner={selectedLearner}
        onSuccess={fetchLearners}
      />
      <ExportLearnersDialog
        open={isExportDialogOpen}
        onOpenChange={setIsExportDialogOpen}
        learners={filteredLearners}
        gradeName={selectedGrade ? grades.find(g => g.id === selectedGrade)?.name : undefined}
        streamName={selectedStream ? filteredStreams.find(s => s.id === selectedStream)?.name : undefined}
      />
      <LearnerQuickViewDialog
        open={!!profileModalLearnerId}
        onOpenChange={(isOpen) => {
          if (!isOpen) closeLearnerProfileModal();
        }}
        learnerId={profileModalLearnerId}
      />
      <PromoteLearnerDialog
        open={promoteDialogOpen}
        onOpenChange={setPromoteDialogOpen}
        selectedLearners={selectedLearnerIds}
        currentGrade={currentGradeName || "All Grades"}
        onSuccess={() => {
          setSelectedLearnerIds([]);
          fetchLearners();
        }}
      />
    </DashboardLayout>
  );
};

export default Learners;
