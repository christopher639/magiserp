import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { TimetableGrid } from "@/components/TimetableGrid";
import { TimetableEntry } from "@/hooks/useTimetable";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { azureApi } from "@/integrations/azure/client";
import { useQuery } from "@tanstack/react-query";
import { Calendar } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

const formatTime = (time: string) => {
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours, 10);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

export default function LearnerTimetable() {
  const { t: translatePage } = useLanguage();
  const { academicYears } = useAcademicYears();
  const activeYear = academicYears.find(y => y.is_active)?.year || new Date().getFullYear().toString();
  
  const [selectedYear, setSelectedYear] = useState(activeYear);
  const [selectedTerm, setSelectedTerm] = useState('Term 1');

  // Get current learner's stream info and session token
  const { data: learnerData } = useQuery({
    queryKey: ['currentLearnerStream'],
    queryFn: async () => {
      // Try learner session first
      const learnerSession = localStorage.getItem("learner_session");
      if (learnerSession) {
        try {
          const sessionData = JSON.parse(learnerSession);
          const sessionToken = sessionData?.session_token;
          
          if (sessionToken && sessionData?.current_stream_id && sessionData?.current_grade_id) {
            // Get grade and stream names
            const [gradeRes, streamRes] = await Promise.all([
              azureApi.from("grades").select("name").eq("id", sessionData.current_grade_id).maybeSingle(),
              azureApi.from("streams").select("name").eq("id", sessionData.current_stream_id).maybeSingle(),
            ]);
            
            return {
              streamId: sessionData.current_stream_id,
              gradeId: sessionData.current_grade_id,
              gradeName: gradeRes.data?.name,
              streamName: streamRes.data?.name,
              firstName: sessionData.first_name,
              lastName: sessionData.last_name,
              sessionToken: sessionToken,
            };
          }
        } catch (e) {
          console.error("Error parsing learner session", e);
        }
      }
      
      // Fallback to auth user
      const { data: { user } } = await azureApi.auth.getUser();
      if (user) {
        const { data } = await azureApi
          .from("learners")
          .select(`
            id, first_name, last_name, current_stream_id, current_grade_id,
            grade:grades(name),
            stream:streams(name)
          `)
          .eq("user_id", user.id)
          .maybeSingle();
        
        if (data) {
          return {
            streamId: data.current_stream_id,
            gradeId: data.current_grade_id,
            gradeName: (data.grade as { name: string } | null)?.name,
            streamName: (data.stream as { name: string } | null)?.name,
            firstName: data.first_name,
            lastName: data.last_name,
            sessionToken: null,
          };
        }
      }
      return null;
    },
  });

  // Fetch timetable using the session-based function
  const { data: entries = [], isLoading } = useQuery({
    queryKey: ['learnerTimetable', selectedYear, selectedTerm, learnerData?.sessionToken, learnerData?.streamId],
    queryFn: async () => {
      // If we have a session token, use the secure function
      if (learnerData?.sessionToken) {
        const { data, error } = await azureApi.rpc('get_learner_timetable_by_session', {
          p_session_token: learnerData.sessionToken,
          p_academic_year: selectedYear,
          p_term: selectedTerm
        });
        
        if (error) {
          console.error('Error fetching learner timetable:', error);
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
      
      // Fallback: use the regular backend query when the learner session is authenticated.
      if (learnerData?.streamId && learnerData?.gradeId) {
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
          .eq("stream_id", learnerData.streamId)
          .eq("grade_id", learnerData.gradeId)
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
    enabled: !!selectedYear && !!selectedTerm && !!learnerData,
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
          <div>
            {isLoading ? (
              <div className="flex items-center justify-center h-64">
                <p className="text-muted-foreground">{translatePage("Loading timetable...")}</p>
              </div>
            ) : entries.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-64 text-center">
                  <Calendar className="h-12 w-12 text-muted-foreground/50 mb-4" />
                  <p className="text-muted-foreground">{translatePage("No timetable available for this term")}</p>
                </div>
              ) : (
              <TimetableGrid entries={sortedEntries} viewMode="learner" isAdmin={false} />
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
