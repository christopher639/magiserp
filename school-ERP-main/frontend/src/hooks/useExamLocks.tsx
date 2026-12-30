import { useQuery, useQueryClient } from "@tanstack/react-query";
import { azureApi } from "@/integrations/azure/client";

export interface ExamLock {
  id: string;
  academic_year: string;
  term: string;
  exam_type: string;
  locked_by: string;
  locked_at: string;
  notes: string | null;
}

export function useExamLocks() {
  const queryClient = useQueryClient();

  const { data: locks = [], isLoading } = useQuery({
    queryKey: ["exam-locks"],
    queryFn: async () => {
      const { data, error } = await azureApi
        .from("exam_locks")
        .select("*")
        .order("locked_at", { ascending: false });
      if (error) throw error;
      return data as ExamLock[];
    },
    staleTime: 30 * 1000,
  });

  const isLocked = (academicYear: string, term: string, examType: string): boolean => {
    return locks.some(
      (l) =>
        l.academic_year === academicYear &&
        l.term === term &&
        l.exam_type.toLowerCase() === examType.toLowerCase()
    );
  };

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["exam-locks"] });

  return { locks, isLoading, isLocked, invalidate };
}
