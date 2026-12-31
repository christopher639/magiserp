import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { useGradingScales } from "@/hooks/useGradingScales";
import { useMemo } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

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
  stream_name?: string; // Stream name for multi-stream reports
  marks: Record<string, number | null>;
  examMarks?: Record<string, Record<string, number | null>>;
  total: number;
  average: number;
}

interface ReportData {
  learners: LearnerRecord[];
  learningAreas: Array<{ id: string; code: string; name: string }>;
  examTypes?: ExamTypeInfo[];
  gradeName: string;
  streamName?: string;
}

interface SignatureData {
  directorSignatureUrl?: string;
  headTeacherSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  headTeacherName?: string;
  classTeacherName?: string;
}

interface PrintablePerformanceReportProps {
  data: ReportData;
  filters: {
    academicYear: string;
    term: string;
    examType: string;
  };
  signatures?: SignatureData;
}

export const PrintablePerformanceReportNew = ({ data, filters, signatures }: PrintablePerformanceReportProps) => {
  const { t } = useLanguage();
  const { schoolInfo } = useSchoolInfo();
  const { gradingScales, getGrade } = useGradingScales();

  const classAverage = data.learners.length > 0
    ? (data.learners.reduce((sum, l) => sum + l.average, 0) / data.learners.length).toFixed(1)
    : "0";

  const getGradeCategory = (average: number): string => {
    const grade = getGrade(average);
    return grade?.grade_name || "-";
  };

  // Check if showing combined/all exam types
  const showExamColumns = filters.examType === "Combined Average" || filters.examType === "All Types";
  const examTypes = data.examTypes || [];

  // Calculate class averages for each learning area and sort by highest to lowest
  const sortedLearningAreas = useMemo(() => {
    // Calculate averages for each learning area
    const learningAreaAverages: Record<string, { total: number; count: number; average: number }> = {};
    
    data.learningAreas.forEach((la) => {
      learningAreaAverages[la.code] = { total: 0, count: 0, average: 0 };
    });
    
    data.learners.forEach((learner) => {
      data.learningAreas.forEach((la) => {
        const mark = learner.marks[la.code];
        if (mark !== null && mark !== undefined) {
          learningAreaAverages[la.code].total += mark;
          learningAreaAverages[la.code].count += 1;
        }
      });
    });

    // Calculate the final average for each learning area
    Object.keys(learningAreaAverages).forEach((code) => {
      const stats = learningAreaAverages[code];
      learningAreaAverages[code].average = stats.count > 0 ? stats.total / stats.count : 0;
    });

    // Sort learning areas by class average (highest to lowest)
    const sorted = [...data.learningAreas].sort((a, b) => {
      const avgA = learningAreaAverages[a.code]?.average || 0;
      const avgB = learningAreaAverages[b.code]?.average || 0;
      return avgB - avgA; // Descending order
    });

    return { sorted, averages: learningAreaAverages };
  }, [data.learningAreas, data.learners]);

  return (
    <div className="p-6 bg-white text-black print-report-container" style={{ fontSize: "14px", position: "relative" }}>
      <style>
        {t("\n          .print-report-container th,\n          .print-report-container td {\n            text-align: center;\n            vertical-align: middle;\n            padding: 10px 8px;\n            line-height: 1.4;\n            height: 40px;\n          }\n          .report-watermark {\n            position: absolute;\n            top: 50%;\n            left: 50%;\n            transform: translate(-50%, -50%);\n            opacity: 0.06;\n            z-index: 0;\n            pointer-events: none;\n          }\n          .print-report-container > :not(.report-watermark) {\n            position: relative;\n            z-index: 1;\n          }\n\n          @media print {\n            @page {\n              margin: 15mm 12mm;\n            }\n            .print-report-container table {\n              page-break-inside: auto;\n            }\n            .print-report-container table tr {\n              page-break-inside: avoid;\n              page-break-after: auto;\n            }\n            .print-report-container table thead {\n              display: table-header-group;\n            }\n            .report-watermark {\n              position: fixed;\n            }\n          }\n        ")}
      </style>
      {schoolInfo?.logo_url && (
        <div className="report-watermark">
          <img
            src={schoolInfo.logo_url}
            alt={t("School Logo Watermark")}
            style={{ width: "320px", height: "320px", objectFit: "contain" }}
          />
        </div>
      )}
      {/* Header */}
      <div className="text-center mb-4 border-b-2 border-black pb-3">
        <div className="flex items-center justify-center gap-4 mb-2">
          {schoolInfo?.logo_url && (
            <img 
              src={schoolInfo.logo_url} 
              alt={t("School Logo")}
              className="h-14 w-14 object-contain"
            />
          )}
          <div>
            <h1 className="text-lg font-bold uppercase">
              {schoolInfo?.school_name || "School"}
            </h1>
            {schoolInfo?.motto && (
              <p className="text-[14px] italic">"{schoolInfo.motto}"</p>
            )}
          </div>
        </div>
        {schoolInfo?.address && (
          <p className="text-[14px]">{schoolInfo.address}</p>
        )}
        <div className="flex justify-center gap-4 text-[14px] mt-1">
          {schoolInfo?.phone && <span>{t("Tel:")} {schoolInfo.phone}</span>}
          {schoolInfo?.email && <span>{t("Email:")} {schoolInfo.email}</span>}
        </div>
      </div>

      {/* Report Title */}
      <div className="mb-4">
        <h2 className="text-sm font-bold text-center uppercase mb-2">

          {t("Performance Report")}
        </h2>
        
        {/* Filters Summary */}
        <div className="flex flex-wrap justify-center gap-4 text-[14px] border border-black p-2">
          <div>
            <span className="font-semibold">{t("Academic Year:")}</span> {filters.academicYear}
          </div>
          <div>
            <span className="font-semibold">{t("Term:")}</span> {filters.term}
          </div>
          <div>
            <span className="font-semibold">{t("Exam:")}</span> {filters.examType}
          </div>
          <div>
            <span className="font-semibold">{t("Grade:")}</span> {data.gradeName}
          </div>
          {data.streamName && (
            <div>
              <span className="font-semibold">{t("Stream:")}</span> {data.streamName}
            </div>
          )}
        </div>
      </div>

      {/* Performance Table */}
      {(() => {
        const { sorted: sortedAreas, averages: learningAreaAverages } = sortedLearningAreas;

        // Check if this is an "All Streams" report
        const isAllStreams = data.streamName === "All Streams";

        return (
          <table className="w-full border-collapse" style={{ fontSize: "14px" }}>
            <thead>
              <tr className="bg-gray-100">
                <th className="border border-black p-1.5 text-left" style={{ fontSize: "14px" }}>#</th>
                <th className="border border-black p-1.5 text-left" style={{ fontSize: "14px" }}>{t("Adm No.")}</th>
                <th className="border border-black p-1.5 text-left" style={{ minWidth: "80px", fontSize: "14px" }}>{t("Name")}</th>
                {isAllStreams && (
                  <th className="border border-black p-1.5 text-left" style={{ fontSize: "14px" }}>{t("Stream")}</th>
                )}
                {sortedAreas.map((la) => {
                  const avg = learningAreaAverages[la.code]?.average || 0;
                  return (
                    <th key={la.id} className="border border-black p-1.5 text-center font-bold" title={`${la.name} (Class Avg: ${Math.round(avg)}%)`} style={{ fontSize: "14px" }}>
                      {la.code}
                    </th>
                  );
                })}
                <th className="border border-black p-1.5 text-center font-bold" style={{ fontSize: "14px" }}>{t("Avg")}</th>
                <th className="border border-black p-1.5 text-center font-bold" style={{ fontSize: "14px" }}>{t("Grade")}</th>
              </tr>
            </thead>
            <tbody>
              {data.learners.map((learner, index) => (
                <tr key={learner.id}>
                  <td className="border border-black p-1.5" style={{ fontSize: "14px" }}>{index + 1}</td>
                  <td className="border border-black p-1.5 font-mono" style={{ fontSize: "14px" }}>{learner.admission_number}</td>
                  <td className="border border-black p-1.5 whitespace-nowrap" style={{ fontSize: "14px" }}>
                    {learner.first_name} {learner.last_name}
                  </td>
                  {isAllStreams && (
                    <td className="border border-black p-1.5 whitespace-nowrap" style={{ fontSize: "14px" }}>
                      {learner.stream_name || "-"}
                    </td>
                  )}
                  {sortedAreas.map((la) => (
                    <td key={la.id} className="border border-black p-1.5 text-center" style={{ fontSize: "14px" }}>
                      {learner.marks[la.code] !== null ? learner.marks[la.code] : ""}
                    </td>
                  ))}
                  <td className="border border-black p-1.5 text-center font-bold" style={{ fontSize: "14px" }}>{learner.average}%</td>
                  <td className="border border-black p-1.5 text-center font-bold" style={{ fontSize: "14px" }}>{getGradeCategory(learner.average)}</td>
                </tr>
              ))}
              {/* Class Averages Row - Percentage */}
              {data.learners.length > 0 && (
                <tr className="bg-gray-200 font-semibold">
                  <td className="border border-black p-1.5" colSpan={isAllStreams ? 4 : 3} style={{ fontSize: "14px" }}>

                    {t("Class Average (%)")}
                  </td>
                  {sortedAreas.map((la) => {
                    const avg = learningAreaAverages[la.code]?.average;
                    const displayAvg = avg !== undefined && avg > 0 ? Math.round(avg) : null;
                    return (
                      <td key={la.id} className="border border-black p-1.5 text-center" style={{ fontSize: "14px" }}>
                        {displayAvg !== null ? `${displayAvg}%` : "-"}
                      </td>
                    );
                  })}
                  <td className="border border-black p-1.5 text-center" style={{ fontSize: "14px" }}>{classAverage}%</td>
                  <td className="border border-black p-1.5 text-center" style={{ fontSize: "14px" }}>{getGradeCategory(Number(classAverage))}</td>
                </tr>
              )}
              {/* Class Averages Row - Grade */}
              {data.learners.length > 0 && (
                <tr className="bg-gray-300 font-semibold">
                  <td className="border border-black p-1.5" colSpan={isAllStreams ? 4 : 3} style={{ fontSize: "14px" }}>

                    {t("Class Grade")}
                  </td>
                  {sortedAreas.map((la) => {
                    const avg = learningAreaAverages[la.code]?.average;
                    const displayAvg = avg !== undefined && avg > 0 ? Math.round(avg) : null;
                    return (
                      <td key={la.id} className="border border-black p-1.5 text-center" style={{ fontSize: "14px" }}>
                        {displayAvg !== null ? getGradeCategory(displayAvg) : "-"}
                      </td>
                    );
                  })}
                  <td className="border border-black p-1.5 text-center" colSpan={2} style={{ fontSize: "14px" }}>

                    {t("Overall:")} {getGradeCategory(Number(classAverage))}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        );
      })()}

      {data.learners.length === 0 && (
        <p className="text-center py-4 border border-black mt-[-1px]">

          {t("No performance records found for the selected filters.")}
        </p>
      )}

      {/* Summary Statistics */}
      {data.learners.length > 0 && (
        <div className="mt-4 flex gap-4 text-[14px]">
          <div className="border border-black p-2">
            <span className="font-semibold">{t("Total Learners:")}</span> {data.learners.length}
          </div>
          <div className="border border-black p-2">
            <span className="font-semibold">{t("Total Subjects:")}</span> {data.learningAreas.length}
          </div>
          <div className="border border-black p-2">
            <span className="font-semibold">{t("Highest Avg:")}</span> {data.learners[0]?.average}%
          </div>
          <div className="border border-black p-2">
            <span className="font-semibold">{t("Class Avg:")}</span> {classAverage}%
          </div>
        </div>
      )}

      {/* Subject Key */}
      <div className="mt-4 text-[14px]">
        <p className="font-semibold mb-1">{t("Subject Key (sorted by class average - highest to lowest):")}</p>
        <div className="flex flex-wrap gap-2">
          {sortedLearningAreas.sorted.map((la) => {
            const avg = sortedLearningAreas.averages[la.code]?.average || 0;
            return (
              <span key={la.id} className="text-gray-600">
                {la.code} = {la.name} ({Math.round(avg)}%)
              </span>
            );
          })}
        </div>
      </div>

      {/* Grading Key */}
      <div className="mt-2 text-[14px]">
        <p className="font-semibold mb-1">{t("Grading Key:")}</p>
        <div className="flex flex-wrap gap-4 text-gray-600">
          {gradingScales.map(scale => (
            <span key={scale.id}>
              {scale.grade_name} = {scale.description || `${scale.min_percentage}-${scale.max_percentage}%`}
            </span>
          ))}
        </div>
      </div>

      {/* Signatures */}
      <div style={{
        marginTop: "24px",
        paddingTop: "12px",
        borderTop: "1px solid #333",
        display: "flex",
        justifyContent: "space-between",
        fontSize: "14px",
      }}>
        <div style={{ textAlign: "center" }}>
          {signatures?.classTeacherSignatureUrl ? (
            <img src={signatures.classTeacherSignatureUrl} alt={t("Class Teacher Signature")} style={{ height: "45px", maxWidth: "120px", objectFit: "contain", display: "block", margin: "0 auto 4px" }} />
          ) : (
            <div style={{ borderTop: "1px solid #333", width: "130px", margin: "20px auto 4px" }}></div>
          )}
          <div style={{ fontWeight: "bold" }}>{t("Class Teacher")}</div>
          {signatures?.classTeacherName && <div style={{ fontSize: "12px", color: "#555" }}>{signatures.classTeacherName}</div>}
        </div>
        <div style={{ textAlign: "center" }}>
          {signatures?.headTeacherSignatureUrl ? (
            <img src={signatures.headTeacherSignatureUrl} alt={t("Head Teacher Signature")} style={{ height: "45px", maxWidth: "120px", objectFit: "contain", display: "block", margin: "0 auto 4px" }} />
          ) : (
            <div style={{ borderTop: "1px solid #333", width: "130px", margin: "20px auto 4px" }}></div>
          )}
          <div style={{ fontWeight: "bold" }}>{t("Head Teacher")}</div>
          {signatures?.headTeacherName && <div style={{ fontSize: "12px", color: "#555" }}>{signatures.headTeacherName}</div>}
        </div>
        <div style={{ textAlign: "center" }}>
          {signatures?.directorSignatureUrl ? (
            <img src={signatures.directorSignatureUrl} alt={t("Director Signature")} style={{ height: "45px", maxWidth: "120px", objectFit: "contain", display: "block", margin: "0 auto 4px" }} />
          ) : (
            <div style={{ borderTop: "1px solid #333", width: "130px", margin: "20px auto 4px" }}></div>
          )}
          <div style={{ fontWeight: "bold" }}>{t("Director")}</div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-6 pt-3 border-t border-black text-[14px] text-gray-600">
        <p>{t("Generated on:")} {new Date().toLocaleDateString()}  {t("at")} {new Date().toLocaleTimeString()}</p>
      </div>
    </div>
  );
};



