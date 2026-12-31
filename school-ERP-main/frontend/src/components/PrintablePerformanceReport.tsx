import { useMemo, useRef, useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { useExamTypes } from "@/hooks/useExamTypes";
import { useToast } from "@/hooks/use-toast";
import { PrintableLearnerTranscript } from "./PrintableLearnerTranscript";
import { downloadPdfFromElement } from "@/utils/pdfDownload";
import { azureApi } from "@/integrations/azure/client";
import { useLanguage } from "@/contexts/LanguageContext";

interface PerformanceRecord {
  learning_area_id?: string;
  learning_area?: { id?: string; code?: string; name?: string };
  exam_type?: string;
  marks: number | string;
}

interface PrintablePerformanceReportProps {
  learner: any;
  performance: PerformanceRecord[];
  academicYear: string;
  term: string;
  examType?: string;
  gradePosition?: number;
  totalInGrade?: number;
  streamPosition?: number;
  totalInStream?: number;
  learningAreaPositions?: Record<string, { position: number; total: number }>;
}

const getTermLabel = (term: string) => {
  switch (term) {
    case "term_1":
      return "Term 1";
    case "term_2":
      return "Term 2";
    case "term_3":
      return "Term 3";
    default:
      return term;
  }
};

const getExamTypeLabel = (examType?: string) => {
  if (!examType || examType === "all") return "All Types";
  return examType;
};

const toSafeFilePart = (value: string) =>
  value
    .trim()
    .replace(/\s+/g, "_")
    .replace(/[^a-zA-Z0-9_-]/g, "");

export function PrintablePerformanceReport({
  learner,
  performance,
  academicYear,
  term,
  examType,
  gradePosition,
  totalInGrade,
  streamPosition,
  totalInStream,
  learningAreaPositions,
}: PrintablePerformanceReportProps) {
  const { t } = useLanguage();
  const { examTypes } = useExamTypes();
  const { toast } = useToast();
  const printRef = useRef<HTMLDivElement>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [signatureData, setSignatureData] = useState<any>(null);

  // Fetch signatures for the report
  useEffect(() => {
    const fetchSignatures = async () => {
      try {
        const { data: sigs } = await azureApi
          .from("staff_signatures")
          .select("*")
          .eq("is_active", true);

        if (!sigs) return;

        const directorSig = sigs.find((s: any) => s.signer_type === "director");
        const headTeacherSig = sigs.find((s: any) => s.signer_type === "head_teacher");
        
        // Get class teacher for the learner's stream
        let classTeacherSig = null;
        let classTeacherName = "";
        if (learner.current_stream_id || learner.current_stream?.id) {
          const streamId = learner.current_stream_id || learner.current_stream?.id;
          const { data: streamData } = await azureApi
            .from("streams")
            .select("class_teacher_id, class_teacher:teachers!streams_class_teacher_id_fkey(id, first_name, last_name)")
            .eq("id", streamId)
            .maybeSingle();

          if (streamData?.class_teacher_id) {
            classTeacherSig = sigs.find((s: any) => s.signer_type === "class_teacher" && s.signer_id === streamData.class_teacher_id);
            const ct = streamData.class_teacher as any;
            if (ct) classTeacherName = `${ct.first_name} ${ct.last_name}`;
          }
        }

        // Get head teacher name
        let headTeacherName = "";
        if (headTeacherSig?.signer_id) {
          const { data: ht } = await azureApi
            .from("teachers")
            .select("first_name, last_name")
            .eq("id", headTeacherSig.signer_id)
            .maybeSingle();
          if (ht) headTeacherName = `${ht.first_name} ${ht.last_name}`;
        }

        setSignatureData({
          directorSignatureUrl: directorSig?.signature_url,
          headTeacherSignatureUrl: headTeacherSig?.signature_url,
          classTeacherSignatureUrl: classTeacherSig?.signature_url,
          headTeacherName,
          classTeacherName,
        });
      } catch (error) {
        console.error("Error fetching signatures:", error);
      }
    };
    fetchSignatures();
  }, [learner]);

  const reportData = useMemo(() => {
    const activeExamTypes = examTypes
      .filter((et) => et.is_active)
      .sort((a, b) => (a.display_order || 0) - (b.display_order || 0));

    const maxMarksByExamType = new Map<string, number>(
      activeExamTypes.map((et) => [et.name.toLowerCase(), et.max_marks || 100]),
    );

    const learningAreasMap = new Map<string, { id: string; code: string; name: string }>();
    const marksByAreaCode: Record<string, number | null> = {};
    const examMarksByAreaCode: Record<string, Record<string, number | null>> = {};

    const recordsByArea = performance.reduce((acc: Record<string, any[]>, record) => {
      const la = record.learning_area;
      const areaId = record.learning_area_id || la?.id || String(la?.code || la?.name || "");
      const areaCode = String(la?.code || la?.name || "").trim();
      const areaName = String(la?.name || la?.code || "Learning Area").trim();
      if (!areaId || !areaCode) return acc;

      learningAreasMap.set(areaId, { id: areaId, code: areaCode, name: areaName });
      if (!acc[areaCode]) acc[areaCode] = [];
      acc[areaCode].push(record);
      return acc;
    }, {});

    for (const [code, records] of Object.entries(recordsByArea)) {
      const normalizedScores = records
        .map((record) => {
          const maxMarks = maxMarksByExamType.get(String(record.exam_type || "").toLowerCase()) || 100;
          const marks = Number(record.marks);
          if (Number.isNaN(marks)) return null;
          return (marks / maxMarks) * 100;
        })
        .filter((score): score is number => score !== null);

      marksByAreaCode[code] =
        normalizedScores.length > 0
          ? Math.round(
              (normalizedScores.reduce((sum, score) => sum + score, 0) / normalizedScores.length) * 10,
            ) / 10
          : null;

      examMarksByAreaCode[code] = {};
      for (const record of records) {
        const recordExamType = String(record.exam_type || "").trim();
        if (!recordExamType) continue;
        const marks = Number(record.marks);
        examMarksByAreaCode[code][recordExamType] = Number.isNaN(marks) ? null : marks;
      }
    }

    const markValues = Object.values(marksByAreaCode).filter(
      (mark): mark is number => typeof mark === "number",
    );
    const learnerAverage =
      markValues.length > 0
        ? Math.round((markValues.reduce((sum, mark) => sum + mark, 0) / markValues.length) * 10) / 10
        : 0;

    const learningAreas = Array.from(learningAreasMap.values());

    return {
      learnerRecord: {
        id: learner.id,
        admission_number: learner.admission_number || "-",
        first_name: learner.first_name || "",
        last_name: learner.last_name || "",
        photo_url: learner.photo_url || undefined,
        marks: marksByAreaCode,
        examMarks: examMarksByAreaCode,
        total: Math.round(markValues.reduce((sum, mark) => sum + mark, 0)),
        average: learnerAverage,
      },
      learningAreas,
      examTypes: activeExamTypes.map((et) => ({
        id: et.id,
        name: et.name,
        max_marks: et.max_marks || 100,
        display_order: et.display_order || 0,
      })),
      gradeName: learner.current_grade?.name || "Grade",
      streamName: learner.current_stream?.name || undefined,
    };
  }, [examTypes, learner, performance]);

  const handleDownload = async () => {
    if (!printRef.current) return;
    setIsPrinting(true);

    try {
      const learnerNamePart = toSafeFilePart(`${learner.first_name || "Learner"}_${learner.last_name || ""}`);
      const examTypePart = toSafeFilePart(getExamTypeLabel(examType));
      const yearPart = toSafeFilePart(academicYear || "Year");
      const fileName = `${learnerNamePart}_${examTypePart}_${yearPart}_Report_Card.pdf`;

      // Clone into a visible off-screen node for reliable html2canvas capture on mobile browsers.
      const captureNode = printRef.current.cloneNode(true) as HTMLElement;
      captureNode.style.position = "fixed";
      captureNode.style.left = "-10000px";
      captureNode.style.top = "0";
      captureNode.style.opacity = "1";
      captureNode.style.pointerEvents = "none";
      captureNode.style.background = "#ffffff";
      captureNode.style.zIndex = "-1";
      document.body.appendChild(captureNode);

      try {
        await downloadPdfFromElement(captureNode, fileName);
      } finally {
        captureNode.remove();
      }
    } catch (error: any) {
      toast({
        title: t("Download failed"),
        description: error?.message || "Could not save report card to your device.",
        variant: "destructive",
      });
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <>
      <Button onClick={handleDownload} variant="default" size="sm" disabled={isPrinting}>
        {isPrinting ? (
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        ) : (
          <Download className="mr-2 h-4 w-4" />
        )}
        {isPrinting ? "Downloading..." : "Download"}
      </Button>

      <div className="fixed -left-[10000px] top-0 opacity-0 pointer-events-none">
        <div ref={printRef}>
          <PrintableLearnerTranscript
            learner={reportData.learnerRecord}
            learningAreas={reportData.learningAreas}
            examTypes={reportData.examTypes}
            gradePosition={gradePosition}
            totalInGrade={totalInGrade}
            streamPosition={streamPosition}
            totalInStream={totalInStream}
            learningAreaPositions={learningAreaPositions}
            signatures={signatureData || undefined}
            filters={{
              academicYear,
              term: getTermLabel(term),
              examType: getExamTypeLabel(examType),
              gradeName: reportData.gradeName,
              streamName: reportData.streamName,
            }}
          />
        </div>
      </div>
    </>
  );
}
