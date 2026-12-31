import { useState } from "react";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import { useLanguage } from "@/contexts/LanguageContext";

export interface SearchResult {
  id: string;
  type: "learner" | "teacher" | "invoice" | "route" | "staff";
  title: string;
  subtitle?: string;
  route?: string;
  data?: any;
}

export function useAdminSearch() {
  const { t } = useLanguage();
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  // Define available routes
  const routes: SearchResult[] = [
    { id: "dashboard", type: "route", title: t("Dashboard"), route: "/" },
    { id: "learners", type: "route", title: t("Learners"), subtitle: t("Manage students"), route: "/learners" },
    { id: "admissions", type: "route", title: t("Admissions"), subtitle: t("New enrollments"), route: "/admissions" },
    { id: "teachers", type: "route", title: t("Teachers"), subtitle: t("Staff management"), route: "/teachers" },
    { id: "staff", type: "route", title: t("Non-Teaching Staff"), subtitle: t("Support staff"), route: "/non-teaching-staff" },
    { id: "grades", type: "route", title: t("Grades & Streams"), subtitle: t("Class management"), route: "/grades" },
    { id: "performance", type: "route", title: t("Performance"), subtitle: t("Academic records"), route: "/performance" },
    { id: "fees", type: "route", title: t("Fee Management"), subtitle: t("Payments & balances"), route: "/fees" },
    { id: "invoices", type: "route", title: t("Invoices"), subtitle: t("Fee invoices"), route: "/invoices" },
    { id: "communication", type: "route", title: t("Communication"), subtitle: t("Messages & notifications"), route: "/communication" },
    { id: "alumni", type: "route", title: t("Alumni"), subtitle: t("Graduated students"), route: "/alumni" },
    { id: "settings", type: "route", title: t("Settings"), subtitle: t("System configuration"), route: "/settings" },
    { id: "school-info", type: "route", title: t("School Information"), subtitle: t("School details"), route: "/school-info" },
    { id: "users", type: "route", title: t("Users"), subtitle: t("User management"), route: "/users" },
  ];

  const search = async (query: string) => {
    if (!query || query.length < 2) {
      setResults([]);
      return;
    }

    try {
      setLoading(true);
      const searchResults: SearchResult[] = [];

      // Search routes
      const matchingRoutes = routes.filter(
        (route) =>
          route.title.toLowerCase().includes(query.toLowerCase()) ||
          route.subtitle?.toLowerCase().includes(query.toLowerCase())
      );
      searchResults.push(...matchingRoutes);

      // Search learners
      const { data: learners } = await azureApi
        .from("learners")
        .select(`
          id,
          admission_number,
          first_name,
          last_name,
          current_grade:grades(name),
          current_stream:streams(name)
        `)
        .or(
          `first_name.ilike.%${query}%,last_name.ilike.%${query}%,admission_number.ilike.%${query}%`
        )
        .limit(5);

      if (learners) {
        learners.forEach((learner) => {
          searchResults.push({
            id: learner.id,
            type: "learner",
            title: `${learner.first_name} ${learner.last_name}`,
            subtitle: `${learner.admission_number} • ${learner.current_grade?.name || 'N/A'} - ${learner.current_stream?.name || 'N/A'}`,
            route: `/learners`,
            data: learner,
          });
        });
      }

      // Search teachers
      const { data: teachers } = await azureApi
        .from("teachers")
        .select("id, first_name, last_name, employee_number, email")
        .or(
          `first_name.ilike.%${query}%,last_name.ilike.%${query}%,employee_number.ilike.%${query}%,email.ilike.%${query}%`
        )
        .limit(5);

      if (teachers) {
        teachers.forEach((teacher) => {
          searchResults.push({
            id: teacher.id,
            type: "teacher",
            title: `${teacher.first_name} ${teacher.last_name}`,
            subtitle: `${teacher.employee_number || t("No Emp#")} • ${teacher.email}`,
            route: `/teachers`,
            data: teacher,
          });
        });
      }

      // Search invoices
      const { data: invoices } = await azureApi
        .from("student_invoices")
        .select(`
          id,
          invoice_number,
          status,
          total_amount,
          learner:learners(first_name, last_name, admission_number)
        `)
        .ilike("invoice_number", `%${query}%`)
        .limit(5);

      if (invoices) {
        invoices.forEach((invoice) => {
          searchResults.push({
            id: invoice.id,
            type: "invoice",
            title: invoice.invoice_number,
            subtitle: `${invoice.learner?.first_name} ${invoice.learner?.last_name} • ${invoice.status}`,
            route: `/invoices`,
            data: invoice,
          });
        });
      }

      // Search non-teaching staff
      const { data: staff } = await azureApi
        .from("non_teaching_staff")
        .select("id, first_name, last_name, job_title, email")
        .or(
          `first_name.ilike.%${query}%,last_name.ilike.%${query}%,job_title.ilike.%${query}%,email.ilike.%${query}%`
        )
        .limit(5);

      if (staff) {
        staff.forEach((member) => {
          searchResults.push({
            id: member.id,
            type: "staff",
            title: `${member.first_name} ${member.last_name}`,
            subtitle: `${member.job_title} • ${member.email}`,
            route: `/non-teaching-staff`,
            data: member,
          });
        });
      }

      setResults(searchResults);
    } catch (error: any) {
      toast({
        title: t("Search Error"),
        description: error.message,
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  return { results, loading, search };
}
