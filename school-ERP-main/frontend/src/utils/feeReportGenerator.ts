import { translate } from "@/i18n/translations";

const utilityT = (text: string) =>
  typeof window !== "undefined" && localStorage.getItem("preferred_language") === "ar"
    ? translate(text, "ar")
    : text;

interface LearnerFeeBalance {
  admission_number: string;
  first_name: string;
  last_name: string;
  totalFees: number;
  amountPaid: number;
  balance: number;
  status: string;
  current_grade?: { name: string };
  current_stream?: { name: string };
}

export function generateFeeBalanceCSV(
  balances: LearnerFeeBalance[],
  gradeName: string,
  streamName: string | null,
  academicYear: string,
  term: string
): string {
  const headers = [
    utilityT("Admission Number"),
    utilityT("First Name"),
    utilityT("Last Name"),
    utilityT("Grade"),
    utilityT("Stream"),
    utilityT("Total Fees (KSh)"),
    utilityT("Amount Paid (KSh)"),
    utilityT("Balance (KSh)"),
    utilityT("Status"),
  ];

  const rows = balances.map((learner) => [
    learner.admission_number,
    learner.first_name,
    learner.last_name,
    learner.current_grade?.name || gradeName,
    learner.current_stream?.name || streamName || utilityT("N/A"),
    learner.totalFees.toFixed(2),
    learner.amountPaid.toFixed(2),
    learner.balance.toFixed(2),
    learner.status.toUpperCase(),
  ]);

  const csvContent = [
    [`${utilityT("Fee Balance Report")} - ${gradeName}${streamName ? ` - ${streamName}` : ""}`],
    [`${utilityT("Academic Year")}: ${academicYear}`],
    [`${utilityT("Term")}: ${term}`],
    [`${utilityT("Generated")}: ${new Date().toLocaleDateString()}`],
    [],
    headers,
    ...rows,
    [],
    [utilityT("Summary")],
    [utilityT("Total Learners"), balances.length.toString()],
    [utilityT("Total Fees Expected"), balances.reduce((sum, l) => sum + l.totalFees, 0).toFixed(2)],
    [utilityT("Total Amount Paid"), balances.reduce((sum, l) => sum + l.amountPaid, 0).toFixed(2)],
    [utilityT("Total Balance"), balances.reduce((sum, l) => sum + l.balance, 0).toFixed(2)],
  ]
    .map((row) => row.join(","))
    .join("\n");

  return csvContent;
}

export function downloadFeeBalanceReport(
  balances: LearnerFeeBalance[],
  gradeName: string,
  streamName: string | null,
  academicYear: string,
  term: string
): void {
  const csvContent = generateFeeBalanceCSV(balances, gradeName, streamName, academicYear, term);
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);

  const filename = `fee_balance_${gradeName.replace(/\s+/g, "_")}${
    streamName ? `_${streamName.replace(/\s+/g, "_")}` : ""
  }_${academicYear.replace(/\//g, "-")}_${term.replace(/\s+/g, "_")}_${Date.now()}.csv`;

  link.setAttribute("href", url);
  link.setAttribute("download", filename);
  link.style.visibility = "hidden";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}
