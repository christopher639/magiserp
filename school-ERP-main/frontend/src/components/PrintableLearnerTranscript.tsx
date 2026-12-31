import { useSchoolInfo } from "@/hooks/useSchoolInfo";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { useGradingScales } from "@/hooks/useGradingScales";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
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
  photo_url?: string;
  marks: Record<string, number | null>;
  examMarks?: Record<string, Record<string, number | null>>;
  total: number;
  average: number;
}

interface LearningArea {
  id: string;
  code: string;
  name: string;
}

interface SignatureData {
  directorSignatureUrl?: string;
  headTeacherSignatureUrl?: string;
  classTeacherSignatureUrl?: string;
  headTeacherName?: string;
  classTeacherName?: string;
}

interface PrintableLearnerTranscriptProps {
  learner: LearnerRecord;
  learningAreas: LearningArea[];
  examTypes?: ExamTypeInfo[];
  filters: {
    academicYear: string;
    term: string;
    examType: string;
    gradeName?: string;
    streamName?: string;
  };
  gradePosition?: number;
  totalInGrade?: number;
  streamPosition?: number;
  totalInStream?: number;
  learningAreaPositions?: Record<string, { position: number; total: number }>;
  signatures?: SignatureData;
}

export const PrintableLearnerTranscript = ({
  learner,
  learningAreas,
  examTypes = [],
  filters,
  gradePosition,
  totalInGrade,
  streamPosition,
  totalInStream,
  learningAreaPositions,
  signatures,
}: PrintableLearnerTranscriptProps) => {
  const { t } = useLanguage();
  const { schoolInfo: adminSchoolInfo } = useSchoolInfo();
  const { schoolInfo: publicSchoolInfo } = usePublicSchoolInfo();
  // Learner/teacher portals cannot read the restricted school_info table, so fall back to the public view
  const schoolInfo: any = adminSchoolInfo || publicSchoolInfo;
  const { gradingScales } = useGradingScales();
  const [verificationQr, setVerificationQr] = useState("");

  useEffect(() => {
    const verificationData = JSON.stringify({
      report: "learner-performance",
      learner: `${learner.first_name} ${learner.last_name}`.trim(),
      admissionNumber: learner.admission_number,
      grade: filters.gradeName || "",
      stream: filters.streamName || "",
      academicYear: filters.academicYear,
      term: filters.term,
      examType: filters.examType,
    });

    QRCode.toDataURL(verificationData, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 180,
      color: { dark: "#111827", light: "#ffffff" },
    }).then(setVerificationQr).catch(() => setVerificationQr(""));
  }, [learner, filters.academicYear, filters.term, filters.examType, filters.gradeName, filters.streamName]);

  const getGradeFromScale = (marks: number): { grade: string; description: string } => {
    const sortedScales = [...gradingScales].sort((a, b) => b.min_percentage - a.min_percentage);
    for (const scale of sortedScales) {
      if (marks >= scale.min_percentage && marks <= scale.max_percentage) {
        return { grade: scale.grade_name, description: scale.description || '' };
      }
    }
    return { grade: '-', description: '' };
  };

  const showExamColumns = (
    filters.examType === "Combined" ||
    filters.examType === "Combined Average" ||
    filters.examType === "All Types" ||
    filters.examType.toLowerCase() === "combined" ||
    filters.examType.toLowerCase() === "all"
  ) && examTypes.length > 0;

  const subjectsWithMarks = learningAreas.filter(la => learner.marks[la.code] !== null);
  const averageMarks = subjectsWithMarks.length > 0
    ? subjectsWithMarks.reduce((sum, la) => sum + (learner.marks[la.code] || 0), 0) / subjectsWithMarks.length
    : 0;

  const td: React.CSSProperties = {
    border: "1px solid #000",
    padding: "10px 12px",
    verticalAlign: "middle",
    fontSize: "15px",
    color: "#000",
    lineHeight: 1.45,
  };

  const th: React.CSSProperties = {
    ...td,
    fontWeight: "bold",
    textAlign: "center",
    backgroundColor: "#fff",
    fontSize: "15px",
  };

  return (
    <div
      className="bg-white text-black transcript-doc"
      style={{
        fontSize: "16px",
        lineHeight: 1.5,
        pageBreakAfter: "always",
        padding: "12mm",
        position: "relative",
        fontFamily: "Poppins, sans-serif",
      }}
    >
      <style>{t("\n        @media print { @page { margin: 8mm 10mm; } }\n        .transcript-doc table { border-collapse: collapse !important; width: 100%; }\n        .transcript-doc table, .transcript-doc th, .transcript-doc td {\n          border: 1px solid #000 !important;\n          border-color: #000 !important;\n          border-style: solid !important;\n          border-width: 1px !important;\n          color: #000 !important;\n        }\n        .transcript-doc thead th { background: #fff !important; }\n        .transcript-doc tr { page-break-inside: avoid; }\n        @media print {\n          .transcript-doc table, .transcript-doc th, .transcript-doc td {\n            border: 1px solid #000 !important;\n            -webkit-print-color-adjust: exact;\n            print-color-adjust: exact;\n          }\n        }\n      ")}</style>

      {/* Watermark */}
      {schoolInfo?.logo_url && (
        <div style={{
          position: "absolute", top: "50%", left: "50%",
          transform: "translate(-50%, -50%)",
          opacity: 0.06, zIndex: 0, pointerEvents: "none",
        }}>
          <img src={schoolInfo.logo_url} alt="" style={{ width: "300px", height: "300px", objectFit: "contain" }} />
        </div>
      )}

      <div style={{ position: "relative", zIndex: 1 }}>
        {/* Header */}
        <div style={{
          display: "flex", justifyContent: "space-between", alignItems: "center",
          marginBottom: "8px", paddingBottom: "8px", borderBottom: "2px solid #111827",
        }}>
          <div style={{ width: "100px" }}>
            {schoolInfo?.logo_url && (
              <img src={schoolInfo.logo_url} alt={t("School Logo")} style={{ maxWidth: "100px", maxHeight: "100px", objectFit: "contain" }} />
            )}
          </div>
          <div style={{ flex: 1, textAlign: "center", padding: "0 10px" }}>
            <div style={{ fontSize: "24px", fontWeight: "800", letterSpacing: "0.4px", margin: "1px 0" }}>
              {schoolInfo?.school_name || "School Name"}
            </div>
            <div style={{ fontSize: "15px", color: "#555", lineHeight: 1.4 }}>
              {schoolInfo?.address && <div>{schoolInfo.address}</div>}
              {schoolInfo?.phone && <div>{t("Tel:")} {schoolInfo.phone}</div>}
              {schoolInfo?.email && <div>{t("Email:")} {schoolInfo.email}</div>}
            </div>
          </div>
          <div style={{ width: "100px", textAlign: "right" }}>
            {learner.photo_url && (
              <img src={learner.photo_url} alt={t("Learner")} style={{ maxWidth: "100px", maxHeight: "100px", objectFit: "cover", border: "1px solid #ddd", borderRadius: "3px" }} />
            )}
          </div>
        </div>

        {/* Report Title */}
        <div style={{ textAlign: "center", fontSize: "20px", fontWeight: "800", margin: "8px 0 3px", textTransform: "uppercase", letterSpacing: "0.5px" }}>

          {t("Learner Academic Transcript")}
        </div>
        <div style={{ textAlign: "center", fontSize: "13px", color: "#4b5563", marginBottom: "8px" }}>
          {filters.academicYear} · {filters.term.replace("term_", "Term ")} · {filters.examType || "All Types"}
        </div>

        {/* Student Info */}
        <div style={{ margin: "8px 0", padding: "10px 12px", border: "1px solid #9ca3af", borderRadius: "4px", fontSize: "14px", display: "flex", justifyContent: "space-between", gap: "12px" }}>
          <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: "4px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "4px" }}>
              <span><strong>{t("Name:")}</strong> {learner.first_name} {learner.last_name}</span>
              <span><strong>{t("Adm No:")}</strong> {learner.admission_number}</span>
              {filters.gradeName && <span><strong>{t("Grade:")}</strong> {filters.gradeName}</span>}
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "4px" }}>
              {filters.streamName && <span><strong>{t("Stream:")}</strong> {filters.streamName}</span>}
              <span><strong>{t("Overall Grade:")}</strong> {getGradeFromScale(averageMarks).grade}</span>
              {gradePosition && totalInGrade && <span><strong>{t("Grade Pos:")}</strong> {gradePosition}/{totalInGrade}</span>}
              {streamPosition && totalInStream && <span><strong>{t("Stream Pos:")}</strong> {streamPosition}/{totalInStream}</span>}
            </div>
          </div>
        </div>

        {/* Performance Table */}
        <table style={{ width: "100%", borderCollapse: "collapse", margin: "6px 0", fontSize: "15px" }}>
          <thead>
            <tr>
              <th style={{ ...th, textAlign: "left" }}>{t("Learning Area")}</th>
              {showExamColumns && examTypes.map(et => (
                <th key={et.id} style={th}>
                  {et.name}<div style={{ fontSize: "12px", fontWeight: "normal" }}>/{et.max_marks}</div>
                </th>
              ))}
              <th style={th}>{t("Average")}</th>
              <th style={th}>{t("Grade")}</th>
              <th style={th}>{t("Position")}</th>
            </tr>
          </thead>
          <tbody>
            {learningAreas.map((la) => {
              const avgMarks = learner.marks[la.code];
              const gradeInfo = avgMarks !== null ? getGradeFromScale(avgMarks) : null;
              const examData = learner.examMarks?.[la.code] || {};
              return (
                <tr key={la.id}>
                  <td style={{ ...td, textAlign: "left" }}>{la.name}</td>
                  {showExamColumns && examTypes.map(et => {
                    const score = examData[et.name];
                    return (
                      <td key={et.id} style={{ ...td, textAlign: "center" }}>
                        {score !== null && score !== undefined ? score : "-"}
                      </td>
                    );
                  })}
                  <td style={{ ...td, textAlign: "center", fontWeight: "bold" }}>
                    {avgMarks !== null ? avgMarks.toFixed(1) : "-"}
                  </td>
                  <td style={{ ...td, textAlign: "center" }}>
                    <strong>{gradeInfo ? gradeInfo.grade : "-"}</strong>
                  </td>
                  <td style={{ ...td, textAlign: "center", fontWeight: "bold" }}>
                    {learningAreaPositions?.[la.code]
                      ? `${learningAreaPositions[la.code].position}/${learningAreaPositions[la.code].total}`
                      : "-"}
                  </td>
                </tr>
              );
            })}
            {/* Overall Row */}
            <tr style={{ fontWeight: "bold" }}>
              <td style={{ ...td, textAlign: "left" }}>{t("OVERALL")}</td>
              {showExamColumns && examTypes.map(et => (
                <td key={et.id} style={{ ...td, textAlign: "center" }}>-</td>
              ))}
              <td style={{ ...td, textAlign: "center" }}>{averageMarks.toFixed(1)}</td>
              <td style={{ ...td, textAlign: "center" }}>
                <strong>{getGradeFromScale(averageMarks).grade}</strong>
              </td>
              <td style={{ ...td, textAlign: "center" }}>-</td>
            </tr>
          </tbody>
        </table>

        {/* Summary */}
        <div style={{ marginTop: "6px", padding: "10px 12px", border: "1px solid #000", display: "flex", justifyContent: "space-around", fontSize: "15px" }}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "12px", color: "#666" }}>{t("Total Subjects")}</div>
            <strong>{learningAreas.length}</strong>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "12px", color: "#666" }}>{t("Overall Average")}</div>
            <strong>{averageMarks.toFixed(1)}%</strong>
          </div>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: "12px", color: "#666" }}>{t("Overall Grade")}</div>
            <strong>{getGradeFromScale(averageMarks).grade}</strong>
          </div>
        </div>

        {/* Grading Key */}
        <div style={{ marginTop: "6px", padding: "3px 6px" }}>
          <span style={{ fontSize: "12px", fontWeight: "bold" }}>{t("Grading Key:")} </span>
          <span style={{ fontSize: "11px", color: "#555" }}>
            {gradingScales.length > 0
              ? gradingScales
                  .sort((a, b) => b.min_percentage - a.min_percentage)
                  .map(s => `${s.grade_name} (${s.min_percentage}-${s.max_percentage}%)${s.description ? ` ${s.description}` : ""}`)
                  .join("  |  ")
              : "E.E 80-100%  |  M.E 50-79%  |  A.E 30-49%  |  B.E 0-29%"}
          </span>
        </div>

        {/* Signatures */}
        <div style={{
          marginTop: "18px", paddingTop: "12px", borderTop: "1px solid #9ca3af",
          display: "flex", justifyContent: "space-between", fontSize: "12px",
        }}>
          <div style={{ textAlign: "center" }}>
            {signatures?.classTeacherSignatureUrl ? (
              <img
                src={signatures.classTeacherSignatureUrl}
                alt={t("Class Teacher Signature")}
                style={{ height: "38px", maxWidth: "110px", objectFit: "contain", display: "block", margin: "0 auto 3px" }}
              />
            ) : (
              <div style={{ borderTop: "1px solid #333", width: "110px", margin: "20px auto 3px" }} />
            )}
            <div style={{ fontWeight: "bold" }}>{t("Class Teacher")}</div>
            {signatures?.classTeacherName && <div style={{ fontSize: "10px", color: "#555" }}>{signatures.classTeacherName}</div>}
          </div>
          <div style={{ textAlign: "center" }}>
            {signatures?.headTeacherSignatureUrl ? (
              <img
                src={signatures.headTeacherSignatureUrl}
                alt={t("Head Teacher Signature")}
                style={{ height: "38px", maxWidth: "110px", objectFit: "contain", display: "block", margin: "0 auto 3px" }}
              />
            ) : (
              <div style={{ borderTop: "1px solid #333", width: "110px", margin: "20px auto 3px" }} />
            )}
            <div style={{ fontWeight: "bold" }}>{t("Head Teacher")}</div>
            {signatures?.headTeacherName && <div style={{ fontSize: "10px", color: "#555" }}>{signatures.headTeacherName}</div>}
          </div>
          <div style={{ textAlign: "center" }}>
            {signatures?.directorSignatureUrl ? (
              <img
                src={signatures.directorSignatureUrl}
                alt={t("Director Signature")}
                style={{ height: "38px", maxWidth: "110px", objectFit: "contain", display: "block", margin: "0 auto 3px" }}
              />
            ) : (
              <div style={{ borderTop: "1px solid #333", width: "110px", margin: "20px auto 3px" }} />
            )}
            <div style={{ fontWeight: "bold" }}>{t("Director")}</div>
            {schoolInfo?.director_name && <div style={{ fontSize: "10px", color: "#555" }}>{schoolInfo.director_name}</div>}
          </div>
        </div>

        {verificationQr && (
          <div style={{ marginTop: "12px", paddingTop: "8px", borderTop: "1px solid #e5e7eb", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
            <img src={verificationQr} alt={t("Report verification QR code")} style={{ width: "112px", height: "112px" }} />
            <div style={{ fontSize: "9px", color: "#6b7280", marginTop: "3px" }}>{t("Scan to verify this transcript")}</div>
          </div>
        )}

        {/* Footer */}
        <div style={{ marginTop: "6px", textAlign: "center", fontSize: "11px", color: "#777" }}>

          {t("Generated:")} {new Date().toLocaleDateString()}
        </div>
      </div>
    </div>
  );
};
