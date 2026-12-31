import { useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { TimetableGrid } from "@/components/TimetableGrid";
import { TimetableEntry } from "@/hooks/useTimetable";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { azureApi } from "@/integrations/azure/client";
import { useQuery } from "@tanstack/react-query";
import { Calendar } from "lucide-react";
import { TEACHER_SESSION_KEY } from "@/constants/sessionKeys";
import { useLanguage } from "@/contexts/LanguageContext";

const formatTime = (time: string) => {
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

export default function TeacherTimetable() {
  const { t: translatePage } = useLanguage();
  const { academicYears } = useAcademicYears();
  const activeYear = academicYears.find(y => y.is_active)?.year || new Date().getFullYear().toString();
  
  const [selectedYear, setSelectedYear] = useState(activeYear);
  const [selectedTerm, setSelectedTerm] = useState('Term 1');
  const printRef = useRef<HTMLDivElement>(null);

  // Get current teacher's info and session token
  const { data: teacherData, isLoading: isLoadingTeacher } = useQuery({
    queryKey: ['currentTeacher'],
    queryFn: async () => {
      // First try teacher session from localStorage
      const teacherSession =
        typeof window !== "undefined"
          ? localStorage.getItem(TEACHER_SESSION_KEY)
          : null;
      console.log("Teacher session token:", teacherSession ? "found" : "not found");
      
      if (teacherSession) {
        const { data: sessionRows, error } = await (azureApi as any).rpc("validate_teacher_session", {
          p_session_token: teacherSession,
        });
        const data = sessionRows?.[0] || null;
        console.log("Teacher session validation result:", data ? "valid" : "invalid", error);
        
        if (data?.teacher) {
          const teacherProfile = typeof data.teacher === "string" ? JSON.parse(data.teacher) : data.teacher;
          return { 
            ...(teacherProfile as { id: string; first_name: string; last_name: string }),
            sessionToken: teacherSession
          };
        }
      }
      
      // Fallback to auth user
      const { data: { user } } = await azureApi.auth.getUser();
      console.log("Auth user:", user?.id);
      
      if (user) {
        const { data, error } = await azureApi
          .from("teachers")
          .select("id, first_name, last_name")
          .eq("user_id", user.id)
          .maybeSingle();
        console.log("Teacher by auth:", data, error);
        return data ? { ...data, sessionToken: null } : null;
      }
      return null;
    },
  });

  // Fetch timetable using the session-based function
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['teacherTimetable', selectedYear, selectedTerm, teacherData?.sessionToken, teacherData?.id],
    queryFn: async () => {
      // If we have a session token, use the secure function
      if (teacherData?.sessionToken) {
        const { data, error } = await azureApi.rpc('get_teacher_timetable_by_session', {
          p_session_token: teacherData.sessionToken,
          p_academic_year: selectedYear,
          p_term: selectedTerm
        });
        
        if (error) {
          console.error('Error fetching teacher timetable:', error);
          return [];
        }
        
        // Transform the flat result to match TimetableEntry structure
        return (data || []).map((row: any) => ({
          id: row.id,
          grade_id: row.grade_id,
          stream_id: row.stream_id,
          teacher_id: row.teacher_id,
          learning_area_id: row.learning_area_id,
          academic_year: row.academic_year,
          term: row.term,
          day_of_week: row.day_of_week,
          start_time: row.start_time,
          end_time: row.end_time,
          room: row.room,
          entry_type: row.entry_type,
          subject_name: row.subject_name,
          created_at: row.created_at,
          updated_at: row.updated_at,
          grade: row.grade_name ? { name: row.grade_name } : undefined,
          stream: row.stream_name ? { name: row.stream_name } : undefined,
          teacher: row.teacher_first_name ? { 
            first_name: row.teacher_first_name, 
            last_name: row.teacher_last_name 
          } : undefined,
          learning_area: row.learning_area_name ? { name: row.learning_area_name } : undefined,
        })) as TimetableEntry[];
      }
      
      // Fallback: use the regular backend query when the teacher session is authenticated.
      if (teacherData?.id) {
        const { data, error } = await azureApi
          .from("timetable_entries")
          .select(`
            *,
            grade:grades(name),
            stream:streams(name),
            teacher:teachers(first_name, last_name),
            learning_area:learning_areas(name)
          `)
          .eq("academic_year", selectedYear)
          .eq("term", selectedTerm)
          .eq("teacher_id", teacherData.id)
          .order("day_of_week")
          .order("start_time");
        
        if (error) {
          console.error('Error fetching timetable:', error);
          return [];
        }
        return (data || []) as TimetableEntry[];
      }
      
      return [];
    },
    enabled: !!selectedYear && !!selectedTerm && !!teacherData,
  });

  const sortedEntries = useMemo(() => {
    return [...entries].sort((a, b) => {
      if (a.day_of_week !== b.day_of_week) return a.day_of_week - b.day_of_week;
      return a.start_time.localeCompare(b.start_time);
    });
  }, [entries]);

  return (
    <div className="space-y-4">
      <Card>
        <CardContent>
          <div ref={printRef} className="print:p-4">
            <div className="hidden print:block mb-4">
              <h2 className="text-lg font-bold">
                {teacherData?.first_name} {teacherData?.last_name}{translatePage("'s Timetable")}
              </h2>
              <p className="text-sm">{selectedYear} - {selectedTerm}</p>
            </div>
            
            {isLoading ? (
              <div className="flex items-center justify-center h-64">
                <p className="text-muted-foreground">{translatePage("Loading timetable...")}</p>
              </div>
            ) : entries.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-64 text-center">
                <Calendar className="h-12 w-12 text-muted-foreground/50 mb-4" />
                <p className="text-muted-foreground">{translatePage("No timetable entries found for this term")}</p>
              </div>
            ) : (
              <TimetableGrid entries={sortedEntries} viewMode="teacher" isAdmin={false} />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
