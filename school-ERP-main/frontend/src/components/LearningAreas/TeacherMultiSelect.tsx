import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Users } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

type Teacher = {
  id: string;
  first_name: string;
  last_name: string;
  employee_number?: string | null;
};

interface TeacherMultiSelectProps {
  label?: string;
  teachers: Teacher[];
  selectedTeacherIds: string[];
  onToggleTeacher: (teacherId: string) => void;
  disabled?: boolean;
}

export function TeacherMultiSelect({
  label = "Assign Teachers",
  teachers,
  selectedTeacherIds,
  onToggleTeacher,
  disabled,
}: TeacherMultiSelectProps) {
  const { t } = useLanguage();
  const selectedNames = selectedTeacherIds
    .map((id) => {
      const t = teachers.find((x) => x.id === id);
      return t ? `${t.first_name} ${t.last_name}` : null;
    })
    .filter(Boolean) as string[];

  return (
    <div className="space-y-3">
      <Label className="flex items-center gap-2">
        <Users className="h-4 w-4" />
        {label} ({selectedTeacherIds.length}  {t("selected)")}
      </Label>

      <div className="border rounded-lg p-3 bg-muted/30">
        {teachers.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-4">{t("No teachers available")}</p>
        ) : (
          <ScrollArea className="h-40">
            <div className="space-y-2">
              {teachers.map((teacher) => (
                <div
                  key={teacher.id}
                  className="flex items-center space-x-3 p-2 rounded hover:bg-muted/50"
                >
                  <Checkbox
                    id={`teacher-${teacher.id}`}
                    checked={selectedTeacherIds.includes(teacher.id)}
                    onCheckedChange={() => onToggleTeacher(teacher.id)}
                    disabled={disabled}
                  />
                  <Label
                    htmlFor={`teacher-${teacher.id}`}
                    className="cursor-pointer text-sm flex-1"
                  >
                    {teacher.first_name} {teacher.last_name}
                    {teacher.employee_number && (
                      <span className="text-muted-foreground ml-2">({teacher.employee_number})</span>
                    )}
                  </Label>
                </div>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>

      {selectedNames.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {selectedNames.map((name, i) => (
            <Badge key={`${name}-${i}`} variant="secondary" className="text-xs">
              {name}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
