import { useQuery } from "@tanstack/react-query";
import { fetchSchoolInfoData } from "@/hooks/useSchoolInfo";

export function usePublicSchoolInfo() {
  const { data: schoolInfo, isLoading: loading, refetch } = useQuery({
    queryKey: ['publicSchoolInfo'],
    queryFn: fetchSchoolInfoData,
    staleTime: 10 * 60 * 1000,
    gcTime: 60 * 60 * 1000,
  });

  return { schoolInfo: schoolInfo || null, loading, refetch };
}
