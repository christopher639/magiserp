import { useState } from "react";
import { DashboardLayout } from "@/components/Layout/DashboardLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { UserPlus, FileText, Upload, CheckCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useLearners } from "@/hooks/useLearners";
import { Skeleton } from "@/components/ui/skeleton";
import { AddLearnerDialog } from "@/components/AddLearnerDialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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

const Admissions = () => {
  const { t: translatePage } = useLanguage();
  const [isAddLearnerOpen, setIsAddLearnerOpen] = useState(false);
  const { learners, loading, fetchLearners } = useLearners();

  // Get recent admissions (last 15)
  const recentAdmissions = learners
    .sort((a, b) => new Date(b.enrollment_date).getTime() - new Date(a.enrollment_date).getTime())
    .slice(0, 15);

  // Split into columns for multi-column layout
  const getColumns = (items: any[], numCols: number) => {
    const cols: any[][] = Array.from({ length: numCols }, () => []);
    items.forEach((item, idx) => {
      cols[idx % numCols].push({ ...item, originalIndex: idx });
    });
    return cols;
  };

  const renderTable = (items: any[]) => (
    <Card className="overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/50">
            <TableHead className="w-8 py-1.5 px-2 text-[11px] font-medium">#</TableHead>
            <TableHead className="py-1.5 px-2 text-[11px] font-medium">{translatePage("Adm No.")}</TableHead>
            <TableHead className="py-1.5 px-2 text-[11px] font-medium">{translatePage("Name")}</TableHead>
            <TableHead className="py-1.5 px-2 text-[11px] font-medium hidden md:table-cell">{translatePage("Grade")}</TableHead>
            <TableHead className="py-1.5 px-2 text-[11px] font-medium hidden lg:table-cell">{translatePage("Date")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((admission) => (
            <TableRow key={admission.id} className="hover:bg-muted/30">
              <TableCell className="py-1 px-2 text-[11px] text-muted-foreground">{admission.originalIndex + 1}</TableCell>
              <TableCell className="py-1 px-2">
                <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0">{admission.admission_number}</Badge>
              </TableCell>
              <TableCell className="py-1 px-2">
                <div className="flex items-center gap-2">
                  {admission.photo_url ? (
                    <img 
                      src={admission.photo_url} 
                      alt={`${admission.first_name} ${admission.last_name}`}
                      className="h-6 w-6 rounded-full object-cover shrink-0"
                    />
                  ) : (
                    <div className={`h-6 w-6 rounded-full flex items-center justify-center text-white text-[10px] font-bold shrink-0 ${getAvatarColor(admission.first_name, admission.last_name)}`}>
                      {getInitials(admission.first_name, admission.last_name)}
                    </div>
                  )}
                  <div>
                    <p className="text-xs font-medium leading-tight">{admission.first_name} {admission.last_name}</p>
                    <p className="text-[10px] text-muted-foreground md:hidden leading-tight">
                      {admission.current_grade?.name || "-"} {admission.current_stream?.name || ""}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell className="py-1 px-2 hidden md:table-cell">
                <span className="text-xs">{admission.current_grade?.name || "-"} {admission.current_stream?.name || ""}</span>
              </TableCell>
              <TableCell className="py-1 px-2 hidden lg:table-cell">
                <span className="text-[11px] text-muted-foreground">{new Date(admission.enrollment_date).toLocaleDateString()}</span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Card>
  );

  return (
    <DashboardLayout>
      <div className="space-y-4">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-xl font-bold text-foreground">{translatePage("Learner Admissions")}</h1>
            <p className="text-sm text-muted-foreground">{translatePage("Manage new learner registrations")}</p>
          </div>
          <Button className="gap-2 w-full sm:w-auto" size="sm" onClick={() => setIsAddLearnerOpen(true)}>
            <UserPlus className="h-4 w-4" />

            {translatePage("New Admission")}
          </Button>
        </div>

        {/* Admission Process */}
        <Card>
          <CardHeader className="p-3 sm:p-4">
            <CardTitle className="text-sm sm:text-base">{translatePage("Admission Process")}</CardTitle>
            <CardDescription className="text-[11px] sm:text-xs">{translatePage("Follow these steps to admit a new learner")}</CardDescription>
          </CardHeader>
          <CardContent className="p-3 sm:p-4 pt-0">
            <div className="grid gap-3 grid-cols-2 sm:grid-cols-4">
              <div className="flex flex-col items-center text-center space-y-1">
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <FileText className="h-4 w-4 sm:h-5 sm:w-5 text-foreground" />
                </div>
                <h3 className="font-semibold text-[10px] sm:text-xs">{translatePage("1. Basic Info")}</h3>
                <p className="text-[10px] text-muted-foreground hidden sm:block">{translatePage("Enter details")}</p>
              </div>
              <div className="flex flex-col items-center text-center space-y-1">
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <Upload className="h-4 w-4 sm:h-5 sm:w-5 text-foreground" />
                </div>
                <h3 className="font-semibold text-[10px] sm:text-xs">{translatePage("2. Documents")}</h3>
                <p className="text-[10px] text-muted-foreground hidden sm:block">{translatePage("Upload docs")}</p>
              </div>
              <div className="flex flex-col items-center text-center space-y-1">
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <UserPlus className="h-4 w-4 sm:h-5 sm:w-5 text-foreground" />
                </div>
                <h3 className="font-semibold text-[10px] sm:text-xs">{translatePage("3. Assignment")}</h3>
                <p className="text-[10px] text-muted-foreground hidden sm:block">{translatePage("Assign grade")}</p>
              </div>
              <div className="flex flex-col items-center text-center space-y-1">
                <div className="h-8 w-8 sm:h-10 sm:w-10 rounded-full bg-primary/10 flex items-center justify-center">
                  <CheckCircle className="h-4 w-4 sm:h-5 sm:w-5 text-foreground" />
                </div>
                <h3 className="font-semibold text-[10px] sm:text-xs">{translatePage("4. Complete")}</h3>
                <p className="text-[10px] text-muted-foreground hidden sm:block">{translatePage("Get adm no.")}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Recent Admissions - Multi-column tables like Learning Areas */}
        <div>
          <h2 className="text-sm font-semibold mb-2">{translatePage("Recent Admissions")}</h2>
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[1, 2, 3].map((i) => (
                <Card key={i} className="p-3">
                  <div className="space-y-2">
                    {[1, 2, 3, 4].map((j) => (
                      <Skeleton key={j} className="h-8 w-full" />
                    ))}
                  </div>
                </Card>
              ))}
            </div>
          ) : recentAdmissions.length === 0 ? (
            <Card>
              <CardContent className="py-8">
                <div className="text-center">
                  <UserPlus className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                  <p className="text-muted-foreground text-xs mb-2">{translatePage("No recent admissions")}</p>
                  <Button size="sm" onClick={() => setIsAddLearnerOpen(true)}>
                    <UserPlus className="h-4 w-4 mr-1" />

                    {translatePage("Add First Learner")}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <>
              {/* 2 columns on sm/lg, 3 on xl */}
              <div className="hidden sm:grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
                {getColumns(recentAdmissions, 3).map((col, colIdx) => (
                  <div key={colIdx} className={colIdx === 2 ? "hidden xl:block" : ""}>
                    {col.length > 0 && renderTable(col)}
                  </div>
                ))}
              </div>
              {/* Single column on mobile */}
              <div className="sm:hidden">
                {renderTable(recentAdmissions.map((item, idx) => ({ ...item, originalIndex: idx })))}
              </div>
            </>
          )}
        </div>
      </div>

      <AddLearnerDialog 
        open={isAddLearnerOpen} 
        onOpenChange={setIsAddLearnerOpen}
      />
    </DashboardLayout>
  );
};

export default Admissions;
