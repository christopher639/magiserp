import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem } from "@/components/ui/command";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { Check, ChevronsUpDown } from "lucide-react";
import { useGrades } from "@/hooks/useGrades";
import { useStreams } from "@/hooks/useStreams";
import { useTeachers } from "@/hooks/useTeachers";
import { useLearningAreas } from "@/hooks/useLearningAreas";
import { useAcademicYears } from "@/hooks/useAcademicYears";
import { TimetableEntry } from "@/hooks/useTimetable";
import { useLanguage } from "@/contexts/LanguageContext";

interface AddTimetableEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (data: any) => void;
  academicYear: string;
  term: string;
  editingEntry?: TimetableEntry | null;
  isLoading?: boolean;
  prefilledDay?: number;
  prefilledStartTime?: string;
  prefilledGradeId?: string;
  prefilledStreamId?: string;
}

const DAYS = [
  { value: '1', label: 'Monday' },
  { value: '2', label: 'Tuesday' },
  { value: '3', label: 'Wednesday' },
  { value: '4', label: 'Thursday' },
  { value: '5', label: 'Friday' },
];

const TERMS = [
  { value: 'Term 1', label: 'Term 1' },
  { value: 'Term 2', label: 'Term 2' },
  { value: 'Term 3', label: 'Term 3' },
];

const ENTRY_TYPES = [
  { value: 'lesson', label: 'Lesson' },
  { value: 'double_lesson', label: 'Double Lesson' },
  { value: 'games', label: 'Games' },
  { value: 'cocurricular', label: 'Co-curricular' },
  { value: 'break', label: 'Break' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'assembly', label: 'Assembly' },
];

interface LearningAreaComboboxProps {
  learningAreas: any[];
  value: string;
  onValueChange: (value: string) => void;
}

function LearningAreaCombobox({ learningAreas, value, onValueChange }: LearningAreaComboboxProps) {
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const selectedArea = learningAreas.find((area) => area.id === value);

  const filtered = search.trim()
    ? learningAreas.filter((area) =>
        area.code?.toLowerCase().includes(search.toLowerCase()) ||
        area.name?.toLowerCase().includes(search.toLowerCase())
      )
    : learningAreas;

  return (
    <div className="space-y-2">
      <Label className="text-sm">{t("Learning Area")}</Label>
      <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setSearch(""); }}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
          >
            {selectedArea ? (
              <span className="truncate">{selectedArea.code} - {selectedArea.name}</span>
            ) : (
              <span className="text-muted-foreground">{t("Select learning area")}</span>
            )}
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput
              value={search}
              onValueChange={setSearch}
              placeholder={t("Type code or name...")}
              className="h-9"
            />
            <CommandEmpty>{t("No learning area found.")}</CommandEmpty>
            <ScrollArea className="h-[220px]">
              <CommandGroup>
                {filtered.map((area) => (
                  <CommandItem
                    key={area.id}
                    value={area.id}
                    onSelect={() => {
                      onValueChange(area.id);
                      setOpen(false);
                      setSearch("");
                    }}
                    className="cursor-pointer"
                  >
                    <Check
                      className={cn(
                        "mr-2 h-4 w-4 shrink-0",
                        value === area.id ? "opacity-100" : "opacity-0"
                      )}
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="truncate font-medium">{area.code} - {area.name}</span>
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            </ScrollArea>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function AddTimetableEntryDialog({
  open,
  onOpenChange,
  onSubmit,
  academicYear,
  term,
  editingEntry,
  isLoading,
  prefilledDay,
  prefilledStartTime,
  prefilledGradeId,
  prefilledStreamId,
}: AddTimetableEntryDialogProps) {
  const { t } = useLanguage();
  const { grades } = useGrades();
  const { streams } = useStreams();
  const { teachers } = useTeachers();
  const { learningAreas } = useLearningAreas();
  const { academicYears } = useAcademicYears();

  const [formData, setFormData] = useState({
    academic_year: academicYear,
    term: term,
    grade_id: '',
    stream_id: '',
    teacher_id: '',
    learning_area_id: '',
    day_of_week: '',
    start_time: '',
    end_time: '',
    room: '',
    entry_type: 'lesson',
    subject_name: '',
  });

  useEffect(() => {
    if (editingEntry) {
      setFormData({
        academic_year: editingEntry.academic_year,
        term: editingEntry.term,
        grade_id: editingEntry.grade_id,
        stream_id: editingEntry.stream_id,
        teacher_id: editingEntry.teacher_id,
        learning_area_id: editingEntry.learning_area_id || '',
        day_of_week: editingEntry.day_of_week.toString(),
        start_time: editingEntry.start_time.substring(0, 5),
        end_time: editingEntry.end_time.substring(0, 5),
        room: editingEntry.room || '',
        entry_type: editingEntry.entry_type,
        subject_name: editingEntry.subject_name || '',
      });
    } else {
      // Calculate end time (30 minutes after start time by default)
      let endTime = '';
      if (prefilledStartTime) {
        const [hours, minutes] = prefilledStartTime.split(':').map(Number);
        const endMinutes = minutes + 30;
        const endHours = hours + Math.floor(endMinutes / 60);
        endTime = `${String(endHours).padStart(2, '0')}:${String(endMinutes % 60).padStart(2, '0')}`;
      }
      
      setFormData({
        academic_year: academicYear,
        term: term,
        grade_id: prefilledGradeId || '',
        stream_id: prefilledStreamId || '',
        teacher_id: '',
        learning_area_id: '',
        day_of_week: prefilledDay ? prefilledDay.toString() : '',
        start_time: prefilledStartTime || '',
        end_time: endTime,
        room: '',
        entry_type: 'lesson',
        subject_name: '',
      });
    }
  }, [editingEntry, open, academicYear, term, prefilledDay, prefilledStartTime, prefilledGradeId, prefilledStreamId]);

  const filteredStreams = streams.filter(s => s.grade_id === formData.grade_id);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validate required fields
    if (!formData.academic_year || !formData.term || !formData.grade_id || !formData.stream_id || !formData.teacher_id || !formData.day_of_week || !formData.start_time || !formData.end_time) {
      return;
    }

    // Validate time range
    if (formData.start_time >= formData.end_time) {
      return;
    }
    
    const submitData = {
      ...formData,
      day_of_week: parseInt(formData.day_of_week),
      learning_area_id: formData.learning_area_id || null,
      room: formData.room || null,
      subject_name: formData.subject_name || null,
    };

    if (editingEntry) {
      onSubmit({ id: editingEntry.id, ...submitData });
    } else {
      onSubmit(submitData);
    }
  };

  const isBreakType = ['break', 'lunch', 'assembly'].includes(formData.entry_type);

  const isFormValid = formData.academic_year && formData.term && formData.grade_id && formData.stream_id && formData.teacher_id && formData.day_of_week && formData.start_time && formData.end_time && formData.start_time < formData.end_time;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-[95vw] sm:max-w-[95vw] lg:max-w-5xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="text-lg">
            {editingEntry ? 'Edit Timetable Entry' : 'Add Timetable Entry'}
          </DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Label className="text-sm font-medium">{t("Academic Year")} <span className="text-destructive">*</span></Label>
              <Select
                value={formData.academic_year}
                onValueChange={(value) => setFormData({ ...formData, academic_year: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select year")} />
                </SelectTrigger>
                <SelectContent>
                  {academicYears.map(year => (
                    <SelectItem key={year.id} value={year.year}>
                      {year.year}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-medium">{t("Term")} <span className="text-destructive">*</span></Label>
              <Select
                value={formData.term}
                onValueChange={(value) => setFormData({ ...formData, term: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select term")} />
                </SelectTrigger>
                <SelectContent>
                  {TERMS.map(term => (
                    <SelectItem key={term.value} value={term.value}>
                      {t(term.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">{t("Entry Type")}</Label>
              <Select
                value={formData.entry_type}
                onValueChange={(value) => setFormData({ ...formData, entry_type: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select type")} />
                </SelectTrigger>
                <SelectContent>
                  {ENTRY_TYPES.map(type => (
                    <SelectItem key={type.value} value={type.value}>
                      {t(type.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">{t("Day")} <span className="text-destructive">*</span></Label>
              <Select
                value={formData.day_of_week}
                onValueChange={(value) => setFormData({ ...formData, day_of_week: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select day")} />
                </SelectTrigger>
                <SelectContent>
                  {DAYS.map(day => (
                    <SelectItem key={day.value} value={day.value}>
                      {t(day.label)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">{t("Start Time")} <span className="text-destructive">*</span></Label>
              <Input
                type="time"
                value={formData.start_time}
                onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                required
              />
            </div>
            <div className="space-y-2">
              <Label className="text-sm">{t("End Time")} <span className="text-destructive">*</span></Label>
              <Input
                type="time"
                value={formData.end_time}
                onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                required
              />
              {formData.start_time && formData.end_time && formData.start_time >= formData.end_time && (
                <p className="text-xs text-destructive">{t("End time must be after start time")}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label className="text-sm">{t("Grade")} <span className="text-destructive">*</span></Label>
              <Select
                value={formData.grade_id}
                onValueChange={(value) => setFormData({ ...formData, grade_id: value, stream_id: '' })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select grade")} />
                </SelectTrigger>
                <SelectContent>
                  {grades.map(grade => (
                    <SelectItem key={grade.id} value={grade.id}>
                      {grade.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="text-sm">{t("Stream")} <span className="text-destructive">*</span></Label>
              <Select
                value={formData.stream_id}
                onValueChange={(value) => setFormData({ ...formData, stream_id: value })}
                disabled={!formData.grade_id}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select stream")} />
                </SelectTrigger>
                <SelectContent>
                  {filteredStreams.map(stream => (
                    <SelectItem key={stream.id} value={stream.id}>
                      {stream.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm">{t("Teacher")} <span className="text-destructive">*</span></Label>
              <Select
                value={formData.teacher_id}
                onValueChange={(value) => setFormData({ ...formData, teacher_id: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder={t("Select teacher")} />
                </SelectTrigger>
                <SelectContent>
                  {teachers.map(teacher => (
                    <SelectItem key={teacher.id} value={teacher.id}>
                      {teacher.first_name} {teacher.last_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {!isBreakType && (
              <LearningAreaCombobox
                learningAreas={learningAreas}
                value={formData.learning_area_id}
                onValueChange={(value) => setFormData({ ...formData, learning_area_id: value })}
              />
            )}

            {!isBreakType && (
              <div className="space-y-2">
                <Label className="text-sm">{t("Subject Name (optional)")}</Label>
                <Input
                  value={formData.subject_name}
                  onChange={(e) => setFormData({ ...formData, subject_name: e.target.value })}
                  placeholder={t("Custom subject name")}
                />
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-sm">{t("Room (optional)")}</Label>
              <Input
                value={formData.room}
                onChange={(e) => setFormData({ ...formData, room: e.target.value })}
                placeholder={t("e.g., Room 101")}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-4 border-t mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>

              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={isLoading || !isFormValid}>
              {isLoading ? 'Saving...' : editingEntry ? 'Update' : 'Add Entry'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
