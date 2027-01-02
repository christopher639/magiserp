import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AddTeacherDialog } from "@/components/AddTeacherDialog";
import { SendTeacherMessageDialog } from "@/components/SendTeacherMessageDialog";
import { Plus, Search, MoreVertical, Eye, Users, GraduationCap, CheckCircle, XCircle, User, Loader2, X, Send } from "lucide-react";
import { useTeachers } from "@/hooks/useTeachers";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { useIsMobile } from "@/hooks/use-mobile";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useLanguage } from "@/contexts/LanguageContext";

const avatarColors = [
  "bg-red-500", "bg-blue-500", "bg-green-500", "bg-yellow-500", 
  "bg-purple-500", "bg-pink-500", "bg-indigo-500", "bg-teal-500",
  "bg-orange-500", "bg-cyan-500"
];

const getAvatarColor = (name: string) => {
  const index = name.charCodeAt(0) % avatarColors.length;
  return avatarColors[index];
};

const getInitials = (firstName: string, lastName: string) => {
  return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
};

const Teachers = () => {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [sendMessageOpen, setSendMessageOpen] = useState(false);
  const [messageTargetTeacher, setMessageTargetTeacher] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [previewTeacher, setPreviewTeacher] = useState<any>(null);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const { teachers, loading, error, fetchTeachers } = useTeachers();
  const { schoolInfo } = useSchoolInfo();

  const filteredTeachers = teachers.filter(teacher => {
    const matchesSearch = 
      `${teacher.first_name} ${teacher.last_name}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.email.toLowerCase().includes(searchQuery.toLowerCase()) ||
      teacher.employee_number?.toLowerCase().includes(searchQuery.toLowerCase());
    
    if (statusFilter === "all") return matchesSearch;
    if (statusFilter === "active") return matchesSearch && teacher.status === "active";
    if (statusFilter === "inactive") return matchesSearch && teacher.status !== "active";
    if (statusFilter === "with_subjects") return matchesSearch && teacher.specialization;
    return matchesSearch;
  });

  const stats = {
    total: teachers.length,
    active: teachers.filter(t => t.status === "active").length,
    inactive: teachers.filter(t => t.status !== "active").length,
    withSubjects: teachers.filter(t => t.specialization).length,
  };

  const handleTeacherClick = (teacherId: string) => {
    setNavigatingTo(teacherId);
    navigate(`/teachers/${teacherId}`);
  };

  const tableCard = (
    <Card className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <CardHeader className="pb-2 px-4 pt-3 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-4 flex-wrap">
            <CardTitle className="text-base">

              {translatePage("Teachers")}
              <span className="ml-2 text-sm font-normal text-muted-foreground">({filteredTeachers.length})</span>
            </CardTitle>
            {/* Inline filter chips */}
            <div className="flex items-center gap-1.5 flex-wrap">
              {[
                { key: "all", label: "All", count: stats.total, icon: <Users className="h-3 w-3" /> },
                { key: "active", label: "Active", count: stats.active, icon: <CheckCircle className="h-3 w-3" /> },
                { key: "inactive", label: "Inactive", count: stats.inactive, icon: <XCircle className="h-3 w-3" /> },
                { key: "with_subjects", label: "With Subjects", count: stats.withSubjects, icon: <GraduationCap className="h-3 w-3" /> },
              ].map(f => (
                <button
                  key={f.key}
                  onClick={() => setStatusFilter(f.key)}
                  className={cn(
                    "flex items-center gap-1 px-2 py-0.5 rounded text-xs transition-colors cursor-pointer",
                    statusFilter === f.key
                      ? "bg-primary/10 text-primary font-medium"
                      : "text-muted-foreground hover:bg-muted"
                  )}
                >
                  {f.icon}
                  <span>{loading ? "…" : f.count}</span>
                  <span>{f.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0 flex-1 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="space-y-1.5 p-4">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : error && teachers.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-12 text-center" role="alert">
            <Users className="h-10 w-10 text-destructive/60" />
            <p className="text-sm font-medium">{translatePage("Unable to load teachers")}</p>
            <p className="text-sm text-muted-foreground">
              {translatePage("Check that the backend API is running, then try again.")}
            </p>
            <Button size="sm" variant="outline" onClick={() => fetchTeachers()}>
              {translatePage("Retry")}
            </Button>
          </div>
        ) : filteredTeachers.length === 0 ? (
          <div className="text-center py-12">
            <div className="flex flex-col items-center gap-2">
              <Users className="h-10 w-10 text-muted-foreground/40" />
              <p className="text-sm text-muted-foreground">
                {searchQuery ? "No teachers match your search" : "No teachers found"}
              </p>
              {!searchQuery && (
                <Button size="sm" onClick={() => setAddDialogOpen(true)} className="mt-1">
                  <Plus className="h-3.5 w-3.5 mr-1" />

                  {translatePage("Add First Teacher")}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full overflow-auto scrollbar-visible relative">
            {/* Watermark fixed behind scrolling content */}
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
                      <th className="w-[66px] px-1 py-2 text-xs sm:w-[110px] sm:px-2.5 sm:text-sm">{translatePage("Emp. No.")}</th>
                      <th className="w-9 px-1 py-2 text-xs sm:w-10 sm:px-2.5 sm:text-sm">{translatePage("Photo")}</th>
                      <th className="px-1 py-2 sm:px-2.5">{translatePage("Name")}</th>
                      <th className="px-3 py-2 hidden md:table-cell">{translatePage("Phone")}</th>
                      <th className="px-3 py-2 hidden lg:table-cell">{translatePage("Specialization")}</th>
                      <th className="px-3 py-2 hidden lg:table-cell">{translatePage("Class")}</th>
                      <th className="px-3 py-2 hidden xl:table-cell">{translatePage("Hired Date")}</th>
                      <th className="w-[62px] px-1 py-2 text-xs sm:w-[110px] sm:px-2.5 sm:text-sm">{translatePage("Status")}</th>
                      <th className="w-[58px] px-1 py-2 text-right text-xs sm:w-20 sm:px-2.5 sm:text-sm">{translatePage("Profile")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredTeachers.map((teacher) => (
                      <tr
                        key={teacher.id}
                        className={cn(
                          "hover:bg-muted/50 cursor-pointer transition-colors",
                          previewTeacher?.id === teacher.id ? "bg-muted/30" : "",
                          navigatingTo === teacher.id ? "opacity-50" : ""
                        )}
                        onClick={() => {
                          if (isMobile) {
                            handleTeacherClick(teacher.id);
                          } else {
                            setPreviewTeacher(teacher);
                          }
                        }}
                        onDoubleClick={() => handleTeacherClick(teacher.id)}
                      >
                        <td className="px-1 py-1.5 sm:px-2.5">
                          <span className="block truncate font-medium text-foreground text-xs sm:text-sm">
                            {teacher.employee_number || teacher.tsc_number || "N/A"}
                          </span>
                        </td>
                        <td className="px-1 py-1.5 sm:px-2.5">
                          <Avatar className="h-7 w-7">
                            {navigatingTo === teacher.id ? (
                              <AvatarFallback className="bg-muted">
                                <Loader2 className="h-4 w-4 animate-spin text-primary" />
                              </AvatarFallback>
                            ) : (
                              <>
                                <AvatarImage src={teacher.photo_url || ""} />
                                <AvatarFallback className={`${getAvatarColor(teacher.first_name)} text-white text-xs`}>
                                  {getInitials(teacher.first_name, teacher.last_name)}
                                </AvatarFallback>
                              </>
                            )}
                          </Avatar>
                        </td>
                        <td className="min-w-0 px-1 py-1.5 sm:px-2.5">
                          <span className="block truncate font-medium text-foreground text-xs sm:text-sm">{teacher.first_name} {teacher.last_name}</span>
                          <span className="block max-w-[160px] truncate text-xs text-muted-foreground md:hidden">{teacher.phone || 'N/A'}</span>
                        </td>
                        <td className="px-2.5 py-1.5 hidden md:table-cell">
                          <span className="text-sm text-muted-foreground">{teacher.phone || 'N/A'}</span>
                        </td>
                        <td className="px-3 py-1.5 hidden lg:table-cell">
                          <span className={cn("text-sm", teacher.specialization ? "text-foreground" : "text-muted-foreground")}>
                            {teacher.specialization || "N/A"}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 hidden lg:table-cell">
                          {(teacher as any).classStreams?.length > 0 ? (
                            <div className="flex flex-wrap gap-1">
                              {(teacher as any).classStreams.map((cs: any, i: number) => (
                                <Badge key={i} variant="outline" className="text-xs bg-primary/5 text-primary border-primary/20">
                                  {cs.gradeName} {cs.streamName}
                                </Badge>
                              ))}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5 hidden xl:table-cell">
                          <span className="text-sm text-muted-foreground">
                            {teacher.hired_date ? new Date(teacher.hired_date).toLocaleDateString() : 'N/A'}
                          </span>
                        </td>
                        <td className="px-1 py-1.5 sm:px-2.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xs capitalize",
                              teacher.status === "active"
                                ? "bg-emerald-100 text-emerald-800 border-emerald-200 hover:bg-emerald-100"
                                : "text-destructive border-destructive/30 bg-destructive/10"
                            )}
                          >
                            {teacher.status === "active" ? "active" : "inactive"}
                          </Badge>
                        </td>
                        <td className="px-1 py-1.5 text-right sm:px-2.5" onClick={(e) => e.stopPropagation()}>
                          <div className="hidden lg:flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              title={translatePage("Send Message")}
                              onClick={(e) => { e.stopPropagation(); setMessageTargetTeacher(teacher); setSendMessageOpen(true); }}
                            >
                              <Send className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={(e) => { e.stopPropagation(); setPreviewTeacher(teacher); }}
                            >
                              <User className="h-3 w-3" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6"
                              onClick={(e) => { e.stopPropagation(); handleTeacherClick(teacher.id); }}
                            >
                              <Eye className="h-3 w-3" />
                            </Button>
                          </div>
                          <div className="lg:hidden">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-6 w-6">
                                  <MoreVertical className="h-3 w-3" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem onClick={() => { setMessageTargetTeacher(teacher); setSendMessageOpen(true); }}>
                                  <Send className="mr-2 h-3 w-3" />  {translatePage("Send Message")}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => setPreviewTeacher(teacher)}>
                                  <User className="mr-2 h-3 w-3" />  {translatePage("Preview")}
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => handleTeacherClick(teacher.id)}>
                                  <Eye className="mr-2 h-3 w-3" />  {translatePage("View Profile")}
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
        )}
      </CardContent>
    </Card>
  );

  const previewCard = (
    <Card className="h-full flex flex-col min-h-0">
      <CardHeader className="py-3 px-4 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="text-sm">{translatePage("Teacher Preview")}</CardTitle>
          {previewTeacher && (
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              onClick={() => setPreviewTeacher(null)}
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="p-0 flex-1 min-h-0">
        <ScrollArea className="h-full scrollbar-visible" alwaysVisible>
          <div className="space-y-3 px-4 pb-4">
            {previewTeacher ? (
              <>
                <div className="flex items-center gap-3">
                  <Avatar className="h-10 w-10">
                    <AvatarImage src={previewTeacher.photo_url || ""} />
                    <AvatarFallback className={`${getAvatarColor(previewTeacher.first_name)} text-white text-xs`}>
                      {getInitials(previewTeacher.first_name, previewTeacher.last_name)}
                    </AvatarFallback>
                  </Avatar>
                  <div>
                    <p className="font-semibold text-sm">{previewTeacher.first_name} {previewTeacher.last_name}</p>
                    <p className="text-xs text-muted-foreground">{previewTeacher.employee_number || "No employee number"}</p>
                  </div>
                </div>

                <div className="grid gap-1.5 text-sm">
                  {[
                    { label: "Status", value: <Badge variant={previewTeacher.status === "active" ? "default" : "secondary"} className="text-xs capitalize">{previewTeacher.status || "active"}</Badge> },
                    { label: "Class Teacher", value: (previewTeacher as any).classStreams?.length > 0
                      ? <div className="flex flex-wrap gap-1 justify-end">{(previewTeacher as any).classStreams.map((cs: any, i: number) => <Badge key={i} variant="outline" className="text-xs">{cs.gradeName} {cs.streamName}</Badge>)}</div>
                      : <span className="text-xs text-muted-foreground">{translatePage("Not assigned")}</span>
                    },
                    { label: "Specialization", value: previewTeacher.specialization ? <Badge variant="outline" className="text-xs">{previewTeacher.specialization}</Badge> : <span className="text-xs text-muted-foreground">{translatePage("N/A")}</span> },
                    { label: "Email", value: <span className="text-xs text-right break-all">{previewTeacher.email || "N/A"}</span> },
                    { label: "Phone", value: <span className="text-xs">{previewTeacher.phone || "N/A"}</span> },
                    { label: "Hired Date", value: <span className="text-xs">{previewTeacher.hired_date ? new Date(previewTeacher.hired_date).toLocaleDateString() : "N/A"}</span> },
                    { label: "ID Number", value: <span className="text-xs">{previewTeacher.id_number || "N/A"}</span> },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground shrink-0">{label}</span>
                      {value}
                    </div>
                  ))}
                </div>

                <div className="pt-1 flex flex-col gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full gap-2"
                    onClick={() => { setMessageTargetTeacher(previewTeacher); setSendMessageOpen(true); }}
                  >
                    <Send className="h-3.5 w-3.5" />

                    {translatePage("Send Message")}
                  </Button>
                  <Button size="sm" className="w-full" onClick={() => handleTeacherClick(previewTeacher.id)}>

                    {translatePage("Open Profile")}
                  </Button>
                </div>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">{translatePage("Select a teacher to preview details.")}</p>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );

  return (
    <DashboardLayout>
      <div className="flex flex-col h-full min-h-0 gap-3">
        {/* Header - fixed, never scrolls */}
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 shrink-0">
          <div className="flex-shrink-0">
            <h1 className="text-xl font-bold flex items-center gap-2">
              <GraduationCap className="h-6 w-6 text-primary" />

              {translatePage("Teachers")}
            </h1>
            <p className="text-xs text-muted-foreground">{translatePage("Manage teaching staff")}</p>
          </div>
          
          <div className="w-full lg:flex-1 lg:max-w-md lg:mx-4 min-w-0">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                placeholder={translatePage("Search by name, email, or employee number...")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-8 text-sm bg-background border-input"
              />
            </div>
          </div>
          
          <div className="flex gap-2 flex-shrink-0 w-full sm:w-auto">
            <Button
              variant="outline"
              size="sm"
              className="gap-2 flex-1 sm:flex-none"
              onClick={() => { setMessageTargetTeacher(null); setSendMessageOpen(true); }}
            >
              <Send className="h-3.5 w-3.5" />

              {translatePage("Send Message")}
            </Button>
            <Button onClick={() => setAddDialogOpen(true)} size="sm" className="gap-2 flex-1 sm:flex-none">
              <Plus className="h-3.5 w-3.5" />

              {translatePage("Add Teacher")}
            </Button>
          </div>
        </div>

        {/* Teachers Table - only this area scrolls */}
        {isMobile ? (
          tableCard
        ) : previewTeacher ? (
          <ResizablePanelGroup direction="horizontal" className="flex-1 min-h-0">
            <ResizablePanel defaultSize={70} minSize={45}>
              {tableCard}
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={30} minSize={20}>
              {previewCard}
            </ResizablePanel>
          </ResizablePanelGroup>
        ) : (
          tableCard
        )}

        <AddTeacherDialog open={addDialogOpen} onOpenChange={setAddDialogOpen} />
        <SendTeacherMessageDialog
          open={sendMessageOpen}
          onOpenChange={(v) => { setSendMessageOpen(v); if (!v) setMessageTargetTeacher(null); }}
          teachers={teachers}
          preselectedTeacher={messageTargetTeacher}
        />
      </div>
    </DashboardLayout>
  );
};

export default Teachers;
