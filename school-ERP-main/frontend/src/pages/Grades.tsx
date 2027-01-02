import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Users, ArrowUp, FileDown, Settings, Download, Pencil, Trash2, XCircle, Filter } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AddGradeStreamDialog } from "@/components/AddGradeStreamDialog";
import { EditGradeDialog } from "@/components/EditGradeDialog";
import { EditStreamDialog } from "@/components/EditStreamDialog";
import { SetLastGradeDialog } from "@/components/SetLastGradeDialog";
import { PromoteLearnerDialog } from "@/components/PromoteLearnerDialog";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useLearners } from "@/hooks/useLearners";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ScrollArea } from "@/components/ui/scroll-area";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useNavigate } from "react-router-dom";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useToast } from "@/hooks/use-toast";
import { azureApi } from "@/integrations/azure/client";
import { GradeSelect } from "@/components/GradeSelect";
import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useLanguage } from "@/contexts/LanguageContext";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const Grades = () => {
  const { t: translatePage } = useLanguage();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { schoolInfo } = useSchoolInfo();
  const { toast } = useToast();
  const [addStreamDialogOpen, setAddStreamDialogOpen] = useState(false);
  const [editGradeDialogOpen, setEditGradeDialogOpen] = useState(false);
  const [editStreamDialogOpen, setEditStreamDialogOpen] = useState(false);
  const [lastGradeDialogOpen, setLastGradeDialogOpen] = useState(false);
  const [promoteDialogOpen, setPromoteDialogOpen] = useState(false);
  const [deleteGradeDialogOpen, setDeleteGradeDialogOpen] = useState(false);
  const [deleteStreamDialogOpen, setDeleteStreamDialogOpen] = useState(false);
  const [selectedGrade, setSelectedGrade] = useState<any>(null);
  const [selectedStream, setSelectedStream] = useState<any>(null);
  const [selectedGradeId, setSelectedGradeId] = useState<string>("");
  const [selectedStreamId, setSelectedStreamId] = useState<string>("all");
  const [selectedLearners, setSelectedLearners] = useState<string[]>([]);
  const [manageGradeId, setManageGradeId] = useState<string>("");
  const [manageStreamsModalOpen, setManageStreamsModalOpen] = useState(false);
  const [filterDialogOpen, setFilterDialogOpen] = useState(false);
  
  const { grades, loading: gradesLoading, fetchGrades } = useGrades();
  const { streams, loading: streamsLoading, fetchStreams } = useStreams(selectedGradeId);
  const { streams: manageStreams, loading: manageStreamsLoading, fetchStreams: fetchManageStreams } = useStreams(manageGradeId);
  const { learners, loading: learnersLoading, fetchLearners } = useLearners(
    selectedGradeId || undefined,
    selectedStreamId !== "all" ? selectedStreamId : undefined
  );
  const {
    data: chartStreams = [],
    isLoading: chartLoading,
    error: chartError,
  } = useQuery({
    queryKey: ["learners", "grade-stream-distribution"],
    queryFn: async () => {
      const [streamsResult, learnersResult] = await Promise.all([
        azureApi.from("streams").select("id, name, grade_id, capacity, class_teacher_id").order("name"),
        azureApi
          .from("learners")
          .select("current_grade_id, current_stream_id")
          .eq("status", "active")
          .limit(20000),
      ]);

      if (streamsResult.error) throw streamsResult.error;
      if (learnersResult.error) throw learnersResult.error;

      return (streamsResult.data || []).map((stream) => ({
        ...stream,
        learner_count: (learnersResult.data || []).filter(
          (learner) =>
            learner.current_grade_id === stream.grade_id &&
            learner.current_stream_id === stream.id
        ).length,
      }));
    },
  });

  const managedGrade = grades.find((g) => g.id === manageGradeId);
  const streamColors = [
    "hsl(var(--primary))",
    "hsl(var(--info))",
    "hsl(var(--success))",
    "hsl(var(--warning))",
    "hsl(var(--destructive))",
  ];
  const gradeStreamDistribution = grades.map((grade) => ({
    grade: grade.name,
    ...Object.fromEntries(
      chartStreams
        .filter((stream) => stream.grade_id === grade.id)
        .map((stream) => [stream.id, stream.learner_count])
    ),
  }));

  const openGradeSettings = (gradeId: string) => {
    setManageGradeId(gradeId);
    setManageStreamsModalOpen(true);
  };

  const openStreamSettings = (stream: (typeof chartStreams)[number]) => {
    setSelectedStream(stream);
    setEditStreamDialogOpen(true);
  };

  const closeManageStreamsModal = () => {
    setManageStreamsModalOpen(false);
    setManageGradeId("");
  };

  const handleDialogClose = (open: boolean) => {
    setAddStreamDialogOpen(open);
    if (!open) {
      fetchGrades();
      fetchLearners();
      queryClient.invalidateQueries({ queryKey: ["learners", "grade-stream-distribution"] });
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedLearners(learners.map(l => l.id));
    } else {
      setSelectedLearners([]);
    }
  };

  const handleSelectLearner = (learnerId: string, checked: boolean) => {
    if (checked) {
      setSelectedLearners([...selectedLearners, learnerId]);
    } else {
      setSelectedLearners(selectedLearners.filter(id => id !== learnerId));
    }
  };

  const currentGradeName = grades.find(g => g.id === selectedGradeId)?.name || "";
  const loading = gradesLoading || streamsLoading || learnersLoading;

  const handleDeleteGrade = async () => {
    if (!selectedGrade) return;
    try {
      const { error } = await azureApi
        .from("grades")
        .delete()
        .eq("id", selectedGrade.id);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Grade deleted successfully"),
      });
      fetchGrades();
      queryClient.invalidateQueries({ queryKey: ["learners", "grade-stream-distribution"] });
      setDeleteGradeDialogOpen(false);
      setSelectedGrade(null);
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDeleteStream = async () => {
    if (!selectedStream) return;
    try {
      const { error } = await azureApi
        .from("streams")
        .delete()
        .eq("id", selectedStream.id);

      if (error) throw error;

      toast({
        title: translatePage("Success"),
        description: translatePage("Stream deleted successfully"),
      });
      fetchManageStreams();
      fetchGrades();
      queryClient.invalidateQueries({ queryKey: ["learners", "grade-stream-distribution"] });
      setDeleteStreamDialogOpen(false);
      setSelectedStream(null);
    } catch (error: any) {
      toast({
        title: translatePage("Error"),
        description: error.message,
        variant: "destructive",
      });
    }
  };

  const handleDownloadPDF = async () => {
    if (!selectedGradeId || learners.length === 0) {
      toast({
        title: translatePage("No data to download"),
        description: translatePage("Please select a grade with learners first"),
        variant: "destructive",
      });
      return;
    }

    try {
      // Fetch school info
      const { data: schoolInfo } = await azureApi
        .from("school_info")
        .select("*")
        .single();

      const doc = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4",
      });

      const gradeName = grades.find(g => g.id === selectedGradeId)?.name || "";
      const streamName = selectedStreamId !== "all" 
        ? streams.find(s => s.id === selectedStreamId)?.name 
        : "All Streams";

      let yPosition = 15;

      // Add school logo if available
      if (schoolInfo?.logo_url) {
        try {
          const img = new Image();
          img.crossOrigin = "anonymous";
          img.src = schoolInfo.logo_url;
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = reject;
          });
          const logoWidth = 20;
          const logoHeight = (logoWidth * img.height) / img.width;
          doc.addImage(img, "PNG", 14, 10, logoWidth, logoHeight);
          yPosition = Math.max(yPosition, 35);
        } catch (error) {
          console.error("Failed to load logo:", error);
        }
      }

      // Add school header information
      if (schoolInfo) {
        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text(schoolInfo.school_name || "", 40, 15);
        
        doc.setFontSize(9);
        doc.setFont("helvetica", "normal");
        if (schoolInfo.address) {
          doc.text(schoolInfo.address, 40, 21);
        }
        if (schoolInfo.phone || schoolInfo.email) {
          const contact = [schoolInfo.phone, schoolInfo.email].filter(Boolean).join(" | ");
          doc.text(contact, 40, 26);
        }
        yPosition = Math.max(yPosition, 35);
      }

      // Add title and date
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(`${gradeName} - ${streamName}`, 14, yPosition);
      
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.text(`Generated: ${new Date().toLocaleDateString()}`, 14, yPosition + 5);

      // Prepare table headers
      const showStreamColumn = selectedStreamId === "all";
      const headers = [
        "#",
        "Admission No.",
        "Name",
        ...(showStreamColumn ? ["Stream"] : []),
        ...Array(12).fill(""),
      ];

      // Prepare table data
      const tableData = learners.map((learner, index) => [
        (index + 1).toString(),
        learner.admission_number,
        `${learner.first_name} ${learner.last_name}`,
        ...(showStreamColumn ? [learner.stream?.name || "N/A"] : []),
        ...Array(12).fill(""),
      ]);

      // Generate table with page numbers
      autoTable(doc, {
        head: [headers],
        body: tableData,
        startY: yPosition + 10,
        styles: {
          fontSize: 8,
          cellPadding: 2,
          lineWidth: 0.5,
          lineColor: [0, 0, 0],
        },
        headStyles: {
          fillColor: [255, 255, 255],
          textColor: [0, 0, 0],
          fontStyle: "bold",
          halign: "center",
        },
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 25, halign: "left" },
          2: { cellWidth: 35, halign: "left" },
          ...(showStreamColumn ? { 3: { cellWidth: 20, halign: "left" } } : {}),
        },
        margin: { top: yPosition + 10, left: 14, right: 14 },
        tableWidth: "auto",
        didDrawPage: (data) => {
          // Add page numbers
          const pageCount = doc.getNumberOfPages();
          const pageSize = doc.internal.pageSize;
          const pageHeight = pageSize.height || pageSize.getHeight();
          
          doc.setFontSize(8);
          doc.setFont("helvetica", "normal");
          doc.text(
            `Page ${data.pageNumber} of ${pageCount}`,
            data.settings.margin.left,
            pageHeight - 10
          );
        },
      });

      // Save PDF
      const fileName = `${gradeName.replace(/\s+/g, "_")}_${streamName.replace(/\s+/g, "_")}_${new Date().toISOString().split("T")[0]}.pdf`;
      doc.save(fileName);

      toast({
        title: translatePage("PDF Downloaded"),
        description: `Learner list for ${gradeName} has been downloaded`,
      });
    } catch (error) {
      console.error("Error generating PDF:", error);
      toast({
        title: translatePage("Error"),
        description: translatePage("Failed to generate PDF"),
        variant: "destructive",
      });
    }
  };

  return (
    <DashboardLayout>
      <div className="flex flex-col h-full gap-4 min-h-0">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground">{translatePage("Grades & Streams")}</h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => navigate("/settings")}
              aria-label={translatePage("Settings")}
              title={translatePage("Settings")}
            >
              <Settings className="h-4 w-4" />
            </Button>
            <Button
              className="gap-0 sm:gap-2"
              onClick={() => setAddStreamDialogOpen(true)}
              aria-label={translatePage("Add New Stream")}
              title={translatePage("Add New Stream")}
            >
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Add New Stream")}</span>
            </Button>
            <Button
              variant="outline"
              className="gap-0 sm:gap-2"
              onClick={() => setFilterDialogOpen(true)}
              aria-label={translatePage("Filter learners")}
              title={translatePage("Filter learners")}
            >
              <Filter className="h-4 w-4" />
              <span className="hidden sm:inline">{translatePage("Filter learners")}</span>
            </Button>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm sm:text-base">{translatePage("Learners by Grade and Stream")}</CardTitle>
          </CardHeader>
          <CardContent>
            {chartLoading || gradesLoading ? (
              <Skeleton className="h-[280px] w-full" />
            ) : chartError ? (
              <p className="py-8 text-center text-sm text-destructive">
                {translatePage("Unable to load grade and stream chart")}: {chartError.message}
              </p>
            ) : grades.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">{translatePage("No grades available")}</p>
            ) : (
              <ResponsiveContainer width="100%" height={Math.max(260, grades.length * 48)}>
                <BarChart
                  data={gradeStreamDistribution}
                  layout="vertical"
                  margin={{ top: 8, right: 24, left: 8, bottom: 8 }}
                  barCategoryGap="28%"
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="hsl(var(--border))"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }}
                    axisLine={{ stroke: "hsl(var(--border))" }}
                    tickLine={{ stroke: "hsl(var(--border))" }}
                  />
                  <YAxis
                    type="category"
                    dataKey="grade"
                    width={100}
                    tick={(props) => {
                      const grade = grades.find((item) => item.name === props.payload.value);
                      return (
                        <g
                          transform={`translate(${props.x},${props.y})`}
                          role="button"
                          tabIndex={0}
                          aria-label={`${translatePage("Manage grade")}: ${props.payload.value}`}
                          style={{ cursor: "pointer" }}
                          onClick={() => grade && openGradeSettings(grade.id)}
                          onKeyDown={(event) => {
                            if ((event.key === "Enter" || event.key === " ") && grade) {
                              event.preventDefault();
                              openGradeSettings(grade.id);
                            }
                          }}
                        >
                          <text
                            x={-8}
                            y={4}
                            textAnchor="end"
                            fill="hsl(var(--foreground))"
                            fontSize={12}
                          >
                            {props.payload.value}
                          </text>
                        </g>
                      );
                    }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(value: number, name: string) => [
                      value,
                      chartStreams.find((stream) => stream.id === name)?.name || name,
                    ]}
                    labelFormatter={(label) => `${translatePage("Grade")}: ${label}`}
                    contentStyle={{
                      backgroundColor: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "8px",
                    }}
                    labelStyle={{ color: "hsl(var(--foreground))" }}
                    itemStyle={{ color: "hsl(var(--foreground))" }}
                  />
                  <Legend
                    formatter={(value) => (
                      <span className="text-foreground">
                        {chartStreams.find((stream) => stream.id === value)?.name || value}
                      </span>
                    )}
                  />
                  {chartStreams.map((stream, index) => (
                    <Bar
                      key={stream.id}
                      dataKey={stream.id}
                      name={stream.id}
                      stackId="streams"
                      fill={streamColors[index % streamColors.length]}
                      cursor="pointer"
                      onClick={() => openStreamSettings(stream)}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Grade overview table */}
        <div className="rounded-lg border border-border overflow-hidden flex flex-col flex-1 min-h-0">
          {/* Sticky header */}
          <div className="overflow-x-auto flex-shrink-0">
            <table className="min-w-full">
              <thead className="border-b border-border bg-muted/50">
                <tr className="text-left font-medium text-muted-foreground text-sm">
                  <th className="px-2.5 py-2">{translatePage("Grade")}</th>
                  <th className="px-2.5 py-2 hidden sm:table-cell">{translatePage("Level")}</th>
                  <th className="px-2.5 py-2 text-center">{translatePage("Learners")}</th>
                  <th className="px-2.5 py-2 text-center hidden md:table-cell">{translatePage("Streams")}</th>
                  <th className="px-2.5 py-2 hidden lg:table-cell">{translatePage("Status")}</th>
                  <th className="px-2.5 py-2 text-right">{translatePage("Actions")}</th>
                </tr>
              </thead>
            </table>
          </div>
          {/* Scrollable body with watermark */}
          <div className="flex-1 overflow-auto relative min-h-0">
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
            <div className="overflow-x-auto">
              <table className="min-w-full">
                <tbody className="divide-y divide-border">
                  {gradesLoading ? (
                    <>
                      {[1, 2, 3, 4, 5].map((index) => (
                        <tr key={index}>
                          <td className="px-2.5 py-1.5"><Skeleton className="h-4 w-24" /></td>
                          <td className="px-2.5 py-1.5 hidden sm:table-cell"><Skeleton className="h-4 w-16" /></td>
                          <td className="px-2.5 py-1.5"><Skeleton className="h-4 w-10 mx-auto" /></td>
                          <td className="px-2.5 py-1.5 hidden md:table-cell"><Skeleton className="h-4 w-10 mx-auto" /></td>
                          <td className="px-2.5 py-1.5 hidden lg:table-cell"><Skeleton className="h-4 w-14" /></td>
                          <td className="px-2.5 py-1.5"><Skeleton className="h-7 w-36 ml-auto" /></td>
                        </tr>
                      ))}
                    </>
                  ) : (
                    grades.map((grade) => (
                      <tr key={grade.id} className="hover:bg-muted/40 transition-colors">
                        <td className="px-2.5 py-1.5">
                          <span className="font-semibold text-sm text-foreground">{grade.name}</span>
                        </td>
                        <td className="px-2.5 py-1.5 hidden sm:table-cell">
                          <span className="text-sm text-muted-foreground capitalize">{grade.grade_level?.replace(/_/g, " ")}</span>
                        </td>
                        <td className="px-2.5 py-1.5 text-center">
                          <span className="text-sm font-medium">{grade.learner_count || 0}</span>
                        </td>
                        <td className="px-2.5 py-1.5 text-center hidden md:table-cell">
                          <span className="text-sm font-medium">{grade.stream_count || 0}</span>
                        </td>
                        <td className="px-2.5 py-1.5 hidden lg:table-cell">
                          {grade.is_last_grade ? (
                            <Badge variant="secondary" className="text-[10px] font-semibold uppercase tracking-wide">{translatePage("Final")}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-2.5 py-1.5">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => navigate(`/learners?grade=${grade.id}`)}
                              className="h-6 px-2.5 text-xs gap-1 rounded-full font-medium"
                            >
                              <Users className="h-3 w-3" />
                              <span className="hidden sm:inline">{translatePage("Learners")}</span>
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setManageGradeId(grade.id);
                                setManageStreamsModalOpen(true);
                              }}
                              className="h-6 px-2.5 text-xs gap-1 rounded-full font-medium"
                            >
                              <Pencil className="h-3 w-3" />
                              <span className="hidden sm:inline">{translatePage("Manage")}</span>
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <Dialog open={filterDialogOpen} onOpenChange={(open) => { setFilterDialogOpen(open); if (!open) setSelectedLearners([]); }}>
          <DialogContent className="w-[90vw] max-w-[90vw] h-[95vh] max-h-[95vh] p-0 flex flex-col">
            {/* Header: title + filters + actions in one justified row */}
            <div className="px-5 pt-4 pb-4 border-b border-border flex-shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-4">
                {/* Left: title + inline filters */}
                <div className="flex flex-wrap items-center gap-4">
                  <DialogTitle className="text-lg font-semibold flex-shrink-0">{translatePage("Filter Learners")}</DialogTitle>
                  <DialogDescription className="sr-only">{translatePage("Choose a grade and stream to narrow down the learner list.")}</DialogDescription>

                  {/* Grade select */}
                  <div className="flex-shrink-0">
                    <GradeSelect
                      grades={grades}
                      value={selectedGradeId}
                      onValueChange={(val) => { setSelectedGradeId(val); setSelectedLearners([]); }}
                      placeholder={translatePage("Select grade")}
                      className="h-10 w-44"
                      showCounts
                    />
                  </div>

                  {/* Stream select */}
                  <div className="flex-shrink-0">
                    <Select
                      value={selectedStreamId}
                      onValueChange={(val) => { setSelectedStreamId(val); setSelectedLearners([]); }}
                      disabled={!selectedGradeId}
                    >
                      <SelectTrigger id="stream-filter" className="h-10 w-40">
                        <SelectValue placeholder={selectedGradeId ? "All streams" : "—"} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">{translatePage("All Streams")}</SelectItem>
                        {streams.map((s) => (
                          <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Learner count badge */}
                  {selectedGradeId && (
                    <Badge variant="secondary" className="text-sm px-3 py-1 flex-shrink-0">
                      <Users className="mr-1.5 h-3.5 w-3.5" />
                      {learners.length}  {translatePage("learner")}{learners.length !== 1 ? 's' : ''}
                    </Badge>
                  )}
                </div>

                {/* Right: action buttons */}
                <div className="flex items-center gap-2 flex-shrink-0">
                  {selectedLearners.length > 0 && (
                    <>
                      <Button size="default" variant="outline" onClick={() => setPromoteDialogOpen(true)} className="gap-2">
                        <ArrowUp className="h-4 w-4" />

                        {translatePage("Promote (")}{selectedLearners.length})
                      </Button>
                      <Button size="default" variant="outline" onClick={() => navigate("/performance")} className="gap-2">
                        <FileDown className="h-4 w-4" />

                        {translatePage("Performance")}
                      </Button>
                    </>
                  )}
                  {learners.length > 0 && (
                    <Button variant="outline" size="default" onClick={handleDownloadPDF} className="gap-2">
                      <Download className="h-4 w-4" />

                      {translatePage("Download PDF")}
                    </Button>
                  )}
                </div>
              </div>
            </div>

            {/* Learners table — scrollable */}
            <div className="flex-1 min-h-0 relative flex flex-col">
              {/* Fixed watermark — always centered, never scrolls */}
              {schoolInfo?.logo_url && (
                <div
                  className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center"
                  aria-hidden="true"
                >
                  <img
                    src={schoolInfo.logo_url}
                    alt=""
                    className="w-[300px] max-w-[35vw] opacity-[0.06] select-none"
                    draggable={false}
                  />
                </div>
              )}

              {!selectedGradeId ? (
                <div className="flex h-full items-center justify-center text-muted-foreground text-sm">

                  {translatePage("Select a grade to view learners")}
                </div>
              ) : loading ? (
                <div className="p-6"><Skeleton className="h-64 w-full" /></div>
              ) : learners.length === 0 ? (
                <div className="flex h-full items-center justify-center text-muted-foreground text-sm">

                  {translatePage("No learners found for the selected filters")}
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-scroll relative z-10 scrollbar-always">
                  <style>{`
                    .scrollbar-always::-webkit-scrollbar { width: 8px; }
                    .scrollbar-always::-webkit-scrollbar-track { background: hsl(var(--muted)); }
                    .scrollbar-always::-webkit-scrollbar-thumb { background: hsl(var(--border)); border-radius: 4px; }
                    .scrollbar-always::-webkit-scrollbar-thumb:hover { background: hsl(var(--muted-foreground)); }
                  `}</style>
                  <div className="overflow-x-auto">
                    <table className="min-w-full">
                      <thead className="border-b border-border sticky top-0 bg-background z-10">
                        <tr className="text-left text-sm font-medium text-muted-foreground">
                          <th className="pb-3 pt-3 pr-4 pl-6">
                            <Checkbox
                              checked={selectedLearners.length === learners.length && learners.length > 0}
                              onCheckedChange={handleSelectAll}
                            />
                          </th>
                          <th className="pb-3 pt-3 pr-4">{translatePage("Admission #")}</th>
                          <th className="pb-3 pt-3 pr-4">{translatePage("Name")}</th>
                          <th className="pb-3 pt-3 pr-4 hidden sm:table-cell">{translatePage("Gender")}</th>
                          <th className="pb-3 pt-3 pr-4 hidden md:table-cell">{translatePage("Stream")}</th>
                          <th className="pb-3 pt-3 pr-4 hidden md:table-cell">{translatePage("Boarding")}</th>
                          <th className="pb-3 pt-3 pr-6">{translatePage("Status")}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {learners.map((learner) => (
                          <tr
                            key={learner.id}
                            className="text-sm hover:bg-muted/30 transition-colors"
                          >
                            <td className="py-3 pr-4 pl-6">
                              <Checkbox
                                checked={selectedLearners.includes(learner.id)}
                                onCheckedChange={(checked) => handleSelectLearner(learner.id, checked as boolean)}
                              />
                            </td>
                            <td className="py-3 pr-4 font-mono text-xs text-primary">{learner.admission_number}</td>
                            <td className="py-3 pr-4 font-medium">{learner.first_name} {learner.last_name}</td>
                            <td className="py-3 pr-4 capitalize hidden sm:table-cell">{learner.gender}</td>
                            <td className="py-3 pr-4 hidden md:table-cell">
                              <Badge variant="outline">{learner.stream?.name || "N/A"}</Badge>
                            </td>
                            <td className="py-3 pr-4 capitalize hidden md:table-cell">
                              {learner.boarding_status?.replace("_", " ") || "N/A"}
                            </td>
                            <td className="py-3 pr-6">
                              <Badge variant={learner.status === "active" ? "default" : "secondary"}>
                                {learner.status || "active"}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3 border-t border-border flex-shrink-0 flex justify-end">
              <Button variant="outline" onClick={() => setFilterDialogOpen(false)}>{translatePage("Close")}</Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={manageStreamsModalOpen} onOpenChange={(open) => {
          if (!open) {
            closeManageStreamsModal();
          }
        }}>
          <DialogContent className="max-w-2xl space-y-6">
            <DialogHeader>
              <DialogTitle>{translatePage("Manage")} {managedGrade?.name || "Grade"}  {translatePage("streams")}</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">

                {translatePage("Edit grade settings, promote it to final, or update the streams listed below.")}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-lg">
                <p className="text-xs text-amber-800 dark:text-amber-200">
                  <strong>{translatePage("Warning:")}</strong>  {translatePage("Changes here affect all learners tied to this grade. Grades or streams that still have learners cannot be deleted.")}
                </p>
              </div>
              <div className="space-y-3 rounded-lg border border-border p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium text-sm flex items-center gap-2">
                      {managedGrade?.name}
                      {managedGrade?.is_last_grade && (
                        <Badge variant="secondary" className="text-xs">{translatePage("Final Grade")}</Badge>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {managedGrade?.learner_count || 0}  {translatePage("learners •")} {managedGrade?.stream_count || 0}  {translatePage("streams")}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedGrade(managedGrade || null);
                      setEditGradeDialogOpen(true);
                    }}
                  >
                    <Pencil className="h-4 w-4 mr-1" />

                    {translatePage("Edit grade")}
                  </Button>
                  <Button
                    variant={managedGrade?.is_last_grade ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => {
                      setSelectedGrade(managedGrade || null);
                      setLastGradeDialogOpen(true);
                    }}
                  >
                    <ArrowUp className="h-4 w-4 mr-1" />
                    {managedGrade?.is_last_grade ? "Remove Final" : "Set as Final"}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => {
                      setSelectedGrade(managedGrade || null);
                      setDeleteGradeDialogOpen(true);
                    }}
                  >
                    <Trash2 className="h-4 w-4 mr-1" />

                    {translatePage("Delete")}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs uppercase tracking-wide text-muted-foreground">{translatePage("Streams in this grade")}</p>
                  <span className="text-xs text-muted-foreground">{manageStreams.length}  {translatePage("stream")}{manageStreams.length === 1 ? "" : "s"}</span>
                </div>
                {manageStreamsLoading ? (
                  <Skeleton className="h-20 w-full" />
                ) : manageStreams.length === 0 ? (
                  <div className="rounded-lg border border-border/60 p-3 text-sm text-muted-foreground flex items-center gap-2">
                    <XCircle className="h-4 w-4 text-muted-foreground" />
                    <span>{translatePage("No streams added yet for this grade.")}</span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-52 overflow-y-auto">
                    {manageStreams.map((stream) => (
                      <div key={stream.id} className="flex items-center justify-between rounded-lg border border-border/50 p-3">
                        <div>
                          <p className="font-medium text-sm">{stream.name}</p>
                          <p className="text-xs text-muted-foreground">

                            {translatePage("Capacity:")} {stream.capacity || "Unlimited"}
                          </p>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setSelectedStream(stream);
                              setEditStreamDialogOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4 mr-1" />

                            {translatePage("Edit")}
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => {
                              setSelectedStream(stream);
                              setDeleteStreamDialogOpen(true);
                            }}
                          >
                            <Trash2 className="h-4 w-4 mr-1" />

                            {translatePage("Delete")}
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <DialogFooter className="pt-3">
              <Button onClick={closeManageStreamsModal}>{translatePage("Close")}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <AddGradeStreamDialog 
          open={addStreamDialogOpen} 
          onOpenChange={handleDialogClose}
        />

        {selectedGrade && (
          <>
            <EditGradeDialog
              open={editGradeDialogOpen}
              onOpenChange={setEditGradeDialogOpen}
              grade={selectedGrade}
              onSuccess={() => {
                fetchGrades();
                setSelectedGrade(null);
              }}
            />
            <SetLastGradeDialog
              open={lastGradeDialogOpen}
              onOpenChange={setLastGradeDialogOpen}
              gradeId={selectedGrade.id}
              gradeName={selectedGrade.name}
              isCurrentlyLastGrade={selectedGrade.is_last_grade || false}
              onSuccess={fetchGrades}
            />
          </>
        )}

        {selectedStream && (
          <EditStreamDialog
            open={editStreamDialogOpen}
            onOpenChange={setEditStreamDialogOpen}
            stream={selectedStream}
            onSuccess={() => {
              fetchManageStreams();
              fetchGrades();
              queryClient.invalidateQueries({ queryKey: ["learners", "grade-stream-distribution"] });
              setSelectedStream(null);
            }}
          />
        )}

        <AlertDialog open={deleteGradeDialogOpen} onOpenChange={setDeleteGradeDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{translatePage("Delete Grade")}</AlertDialogTitle>
              <AlertDialogDescription>

                {translatePage("Are you sure you want to delete \"")}{selectedGrade?.name}{translatePage("\"? This action cannot be undone.\n                Note: Grades with learners cannot be deleted.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{translatePage("Cancel")}</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteGrade} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">

                {translatePage("Delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <AlertDialog open={deleteStreamDialogOpen} onOpenChange={setDeleteStreamDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{translatePage("Delete Stream")}</AlertDialogTitle>
              <AlertDialogDescription>

                {translatePage("Are you sure you want to delete \"")}{selectedStream?.name}{translatePage("\"? This action cannot be undone.\n                Note: Streams with learners cannot be deleted.")}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{translatePage("Cancel")}</AlertDialogCancel>
              <AlertDialogAction onClick={handleDeleteStream} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">

                {translatePage("Delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <PromoteLearnerDialog
          open={promoteDialogOpen}
          onOpenChange={setPromoteDialogOpen}
          selectedLearners={selectedLearners}
          currentGrade={currentGradeName}
          onSuccess={() => {
            setSelectedLearners([]);
            fetchLearners();
          }}
        />
      </div>
    </DashboardLayout>
  );
};

export default Grades;
