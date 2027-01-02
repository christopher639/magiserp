import { useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

interface ReportFilters {
  academicYear: string;
  term: string;
  examType: string;
  gradeId: string;
  streamId?: string;
}

interface ExamTypeInfo {
  id: string;
  name: string;
  max_marks: number;
  display_order: number;
}

interface LearnerRecord {
  id: string;
  admission_number: string;
  first_name: string;
  last_name: string;
  photo_url?: string;
  stream_name?: string; // Stream name for multi-stream reports
  current_stream_id?: string; // Used for class-teacher signature lookup
  marks: Record<string, number | null>; // By learning area code
  examMarks: Record<string, Record<string, number | null>>; // By learning area code -> exam type name -> marks
  total: number;
  average: number;
  gradePosition?: number;
  totalInGrade?: number;
  streamPosition?: number;
  totalInStream?: number;
  learningAreaPositions?: Record<string, { position: number; total: number }>;
}

interface ReportData {
  learners: LearnerRecord[];
  learningAreas: Array<{ id: string; code: string; name: string }>;
  examTypes: ExamTypeInfo[];
  filters: ReportFilters;
  gradeName: string;
  streamName?: string;
}

export function usePerformanceReport() {
  const { t } = useLanguage();
  const [reportData, setReportData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const createRankMap = (items: Array<{ id: string; score: number }>) => {
    const sorted = [...items].sort((a, b) => b.score - a.score);
    const rankMap = new Map<string, number>();
    let currentRank = 0;
    let lastScore: number | null = null;

    sorted.forEach((item, index) => {
      if (lastScore === null || item.score !== lastScore) {
        currentRank = index + 1;
        lastScore = item.score;
      }
      rankMap.set(item.id, currentRank);
    });

    return rankMap;
  };

  const fetchReport = async (filters: ReportFilters) => {
    try {
      setLoading(true);

      // Fetch learning areas registered for the specific grade and academic year.
      const { data: gradeLearningAreas, error: glaError } = await azureApi
        .from("grade_learning_areas")
        .select("learning_area_id")
        .eq("grade_id", filters.gradeId)
        .eq("academic_year", filters.academicYear);

      if (glaError) throw glaError;

      // Resolve the relation explicitly so reports do not depend on nested-select support.
      let learningAreas: Array<{ id: string; code: string; name: string }> = [];
      const learningAreaIds = [...new Set((gradeLearningAreas || [])
        .map((registration) => registration.learning_area_id)
        .filter((id): id is string => Boolean(id)))];
      if (learningAreaIds.length > 0) {
        const { data: registeredLearningAreas, error: registeredAreasError } = await azureApi
          .from("learning_areas")
          .select("id, code, name")
          .in("id", learningAreaIds)
          .order("name");
        if (registeredAreasError) throw registeredAreasError;
        learningAreas = registeredLearningAreas || [];
      } else {
        // Fallback: if no grade registration, fetch all learning areas (backwards compatibility)
        const { data: allLAs, error: laError } = await azureApi
          .from("learning_areas")
          .select("id, code, name")
          .order("name");
        
        if (laError) throw laError;
        learningAreas = allLAs || [];
      }

      // Fetch exam types
      const { data: examTypesData, error: etError } = await azureApi
        .from("exam_types")
        .select("id, name, max_marks, display_order")
        .eq("is_active", true)
        .order("display_order");

      if (etError) throw etError;

      const examTypes: ExamTypeInfo[] = (examTypesData || []).map(et => ({
        id: et.id,
        name: et.name,
        max_marks: et.max_marks || 100,
        display_order: et.display_order || 0,
      }));

      // Fetch grade name
      const { data: grade } = await azureApi
        .from("grades")
        .select("name")
        .eq("id", filters.gradeId)
        .single();

      // Fetch stream name if filtered
      let streamName: string | undefined;
      if (filters.streamId) {
        const { data: stream } = await azureApi
          .from("streams")
          .select("name")
          .eq("id", filters.streamId)
          .single();
        streamName = stream?.name;
      }

      // Fetch all streams for this grade if "All Streams" is selected
      let streamIds: string[] = [];
      let allStreamsSelected = !filters.streamId || filters.streamId === "all";
      
      if (allStreamsSelected) {
        const { data: gradeStreams } = await azureApi
          .from("streams")
          .select("id, name")
          .eq("grade_id", filters.gradeId);
        
        streamIds = gradeStreams?.map(s => s.id) || [];
        streamName = "All Streams";
      }

      // Fetch performance records - filter by grade_id in the performance record
      let perfQuery = azureApi
        .from("performance_records")
        .select("learner_id, learning_area_id, marks, exam_type, stream_id")
        .eq("academic_year", filters.academicYear)
        .eq("grade_id", filters.gradeId);

      if (filters.term !== "all") {
        perfQuery = perfQuery.eq("term", filters.term as any);
      }

      // Only filter by exam_type if not "all" or "combined"
      if (filters.examType !== "all" && filters.examType !== "combined") {
        perfQuery = perfQuery.eq("exam_type", filters.examType);
      }

      // Filter by stream(s)
      if (!allStreamsSelected && filters.streamId) {
        perfQuery = perfQuery.eq("stream_id", filters.streamId);
      } else if (allStreamsSelected && streamIds.length > 0) {
        // When "All Streams" is selected, include records from all streams in this grade
        perfQuery = perfQuery.in("stream_id", streamIds);
      }

      const { data: perfRecords, error: pError } = await perfQuery;
      if (pError) throw pError;

      // Get unique learner IDs from performance records
      const learnerIds = [...new Set(perfRecords?.map(r => r.learner_id) || [])];

      // Fetch learner details for those who have performance records.
      let learners: any[] = [];
      if (learnerIds.length > 0) {
        const { data: learnersData, error: lError } = await azureApi
          .from("learners")
          .select(`
            id, 
            admission_number, 
            first_name, 
            last_name, 
            photo_url,
            current_stream_id
          `)
          .in("id", learnerIds)
          .order("first_name");
        
        if (lError) throw lError;
        learners = learnersData || [];
      }

      const learnerStreamIds = [...new Set(learners
        .map((learner) => learner.current_stream_id)
        .filter((id): id is string => Boolean(id)))];
      const streamNameById = new Map<string, string>();
      if (learnerStreamIds.length > 0) {
        const { data: learnerStreams, error: streamsError } = await azureApi
          .from("streams")
          .select("id, name")
          .in("id", learnerStreamIds);
        if (streamsError) throw streamsError;
        (learnerStreams || []).forEach((stream) => streamNameById.set(stream.id, stream.name));
      }

      // Build marks map: learner_id -> learning_area_id -> exam_type -> marks
      const marksMap = new Map<string, Map<string, Map<string, number>>>();
      
      perfRecords?.forEach((record) => {
        if (!marksMap.has(record.learner_id)) {
          marksMap.set(record.learner_id, new Map());
        }
        const learnerMarks = marksMap.get(record.learner_id)!;
        
        if (!learnerMarks.has(record.learning_area_id)) {
          learnerMarks.set(record.learning_area_id, new Map());
        }
        const areaMarks = learnerMarks.get(record.learning_area_id)!;
        
        const examType = record.exam_type || "Unknown";
        areaMarks.set(examType, Number(record.marks));
      });

      // Build learner records with marks
      const learnerRecords: LearnerRecord[] = learners.map((learner) => {
        const learnerMarksMap = marksMap.get(learner.id);
        const marks: Record<string, number | null> = {};
        const examMarks: Record<string, Record<string, number | null>> = {};
        let totalPercentage = 0;
        let subjectCount = 0;

        learningAreas?.forEach((la) => {
          const areaMarksMap = learnerMarksMap?.get(la.id);
          
          // Initialize exam marks for this learning area
          examMarks[la.code] = {};
          examTypes.forEach(et => {
            examMarks[la.code][et.name] = null;
          });
          
          if (areaMarksMap && areaMarksMap.size > 0) {
            // Fill in actual marks for each exam type
            let areaTotal = 0;
            let examCount = 0;
            
            areaMarksMap.forEach((score, examTypeName) => {
              // Find matching exam type (case-insensitive)
              const matchedExamType = examTypes.find(
                et => et.name.toLowerCase().trim() === examTypeName.toLowerCase().trim()
              );
              
              if (matchedExamType) {
                examMarks[la.code][matchedExamType.name] = score;
                // Calculate percentage for this exam
                const percentage = (score / matchedExamType.max_marks) * 100;
                areaTotal += percentage;
                examCount++;
              }
            });
            
            // Calculate average for this learning area
            if (examCount > 0) {
              const areaAverage = areaTotal / examCount;
              marks[la.code] = Math.round(areaAverage * 10) / 10;
              totalPercentage += areaAverage;
              subjectCount++;
            } else {
              marks[la.code] = null;
            }
          } else {
            marks[la.code] = null;
          }
        });

        // Get stream name from the learner's current stream
        const learnerStreamName = streamNameById.get(learner.current_stream_id) || undefined;

        return {
          id: learner.id,
          admission_number: learner.admission_number,
          first_name: learner.first_name,
          last_name: learner.last_name,
          photo_url: learner.photo_url,
          stream_name: learnerStreamName,
          current_stream_id: learner.current_stream_id,
          marks,
          examMarks,
          total: Math.round(totalPercentage * 10) / 10,
          average: subjectCount > 0 ? Math.round((totalPercentage / subjectCount) * 10) / 10 : 0,
        };
      });

      // Sort by average descending
      learnerRecords.sort((a, b) => b.average - a.average);

      // Compute grade positions from the fetched cohort (all learners in this report scope).
      const validAverages = learnerRecords
        .filter((l) => Number.isFinite(l.average))
        .map((l) => ({ id: l.id, score: l.average }));
      const gradeRankMap = createRankMap(validAverages);
      const totalInGrade = validAverages.length;

      // Compute stream positions within each stream in the fetched cohort.
      const streamRankMap = new Map<string, Map<string, number>>();
      const streamTotals = new Map<string, number>();
      const streamGroups = new Map<string, Array<{ id: string; score: number }>>();

      learnerRecords.forEach((learner) => {
        if (!Number.isFinite(learner.average)) return;
        const key = learner.stream_name || "__no_stream__";
        const existing = streamGroups.get(key) || [];
        existing.push({ id: learner.id, score: learner.average });
        streamGroups.set(key, existing);
      });

      streamGroups.forEach((items, streamKey) => {
        streamRankMap.set(streamKey, createRankMap(items));
        streamTotals.set(streamKey, items.length);
      });

      // Compute learning area rank by report scope (grade or selected stream).
      const learningAreaRankMaps = new Map<string, Map<string, number>>();
      const learningAreaTotals = new Map<string, number>();

      learningAreas.forEach((la) => {
        const areaScores = learnerRecords
          .filter((learner) => learner.marks[la.code] !== null)
          .map((learner) => ({
            id: learner.id,
            score: Number(learner.marks[la.code]),
          }))
          .filter((item) => Number.isFinite(item.score));

        learningAreaRankMaps.set(la.code, createRankMap(areaScores));
        learningAreaTotals.set(la.code, areaScores.length);
      });

      learnerRecords.forEach((learner) => {
        const streamKey = learner.stream_name || "__no_stream__";
        const perAreaPositions: Record<string, { position: number; total: number }> = {};

        learningAreas.forEach((la) => {
          const areaRankMap = learningAreaRankMaps.get(la.code);
          const areaRank = areaRankMap?.get(learner.id);
          const areaTotal = learningAreaTotals.get(la.code) || 0;
          if (areaRank && areaTotal > 0) {
            perAreaPositions[la.code] = { position: areaRank, total: areaTotal };
          }
        });

        learner.gradePosition = gradeRankMap.get(learner.id);
        learner.totalInGrade = totalInGrade > 0 ? totalInGrade : undefined;
        learner.streamPosition = streamRankMap.get(streamKey)?.get(learner.id);
        learner.totalInStream = streamTotals.get(streamKey);
        learner.learningAreaPositions = perAreaPositions;
      });

      setReportData({
        learners: learnerRecords,
        learningAreas: learningAreas || [],
        examTypes,
        filters,
        gradeName: grade?.name || "",
        streamName,
      });

    } catch (error: any) {
      toast({
        title: t("Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return { reportData, loading, fetchReport, setReportData };
}
