import { TimetableEntry } from "@/hooks/useTimetable";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Plus } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export interface EmptyCellClick {
  dayOfWeek: number;
  startTime: string;
}

interface TimetableGridProps {
  entries: TimetableEntry[];
  onEntryClick?: (entry: TimetableEntry) => void;
  onEmptyCellClick?: (cellInfo: EmptyCellClick) => void;
  viewMode: 'grade' | 'teacher' | 'learner';
  isAdmin?: boolean;
}

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const TIME_SLOTS = [
  '07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30',
  '11:00', '11:30', '12:00', '12:30', '13:00', '13:30', '14:00', '14:30',
  '15:00', '15:30', '16:00', '16:30'
];

const ENTRY_TYPE_COLORS: Record<string, string> = {
  lesson: 'bg-slate-100 border-slate-300 text-slate-700',
  double_lesson: 'bg-blue-500/10 border-blue-500/30 text-blue-700',
  games: 'bg-green-500/10 border-green-500/30 text-green-700',
  cocurricular: 'bg-purple-500/10 border-purple-500/30 text-purple-700',
  break: 'bg-amber-500/10 border-amber-500/30 text-amber-700',
  lunch: 'bg-orange-500/10 border-orange-500/30 text-orange-700',
  assembly: 'bg-cyan-500/10 border-cyan-500/30 text-cyan-700',
};

const formatTime = (time: string) => {
  const [hours, minutes] = time.split(':');
  const h = parseInt(hours);
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hour12 = h % 12 || 12;
  return `${hour12}:${minutes} ${ampm}`;
};

// Format time slot to show the 30-minute range
const formatTimeSlotRange = (slot: string) => {
  const [hours, minutes] = slot.split(':').map(Number);
  const startH = hours;
  const startM = minutes;
  
  // Calculate end time (30 minutes later)
  let endM = startM + 30;
  let endH = startH;
  if (endM >= 60) {
    endM = 0;
    endH = startH + 1;
  }
  
  // Format start time
  const startAmpm = startH >= 12 ? 'PM' : 'AM';
  const startHour12 = startH % 12 || 12;
  
  // Format end time
  const endAmpm = endH >= 12 ? 'PM' : 'AM';
  const endHour12 = endH % 12 || 12;
  
  const startStr = `${startHour12}:${startM.toString().padStart(2, '0')}`;
  const endStr = `${endHour12}:${endM.toString().padStart(2, '0')}`;
  
  // Only show AM/PM once if both are the same
  if (startAmpm === endAmpm) {
    return `${startStr} - ${endStr} ${startAmpm}`;
  }
  return `${startStr} ${startAmpm} - ${endStr} ${endAmpm}`;
};

// Find the closest time slot for a given time
const findClosestSlotIndex = (time: string): number => {
  const timeStr = time.substring(0, 5);
  const [hours, minutes] = timeStr.split(':').map(Number);
  const timeInMinutes = hours * 60 + minutes;
  
  let closestIndex = 0;
  let minDiff = Infinity;
  
  TIME_SLOTS.forEach((slot, index) => {
    const [slotHours, slotMinutes] = slot.split(':').map(Number);
    const slotInMinutes = slotHours * 60 + slotMinutes;
    const diff = Math.abs(timeInMinutes - slotInMinutes);
    if (diff < minDiff) {
      minDiff = diff;
      closestIndex = index;
    }
  });
  
  return closestIndex;
};

const getTimeSlotIndex = (time: string) => {
  const timeStr = time.substring(0, 5);
  const exactIndex = TIME_SLOTS.indexOf(timeStr);
  // If exact match found, use it; otherwise find closest
  return exactIndex >= 0 ? exactIndex : findClosestSlotIndex(time);
};

// Calculate span based on actual duration in minutes, converted to slot count
const calculateSlotSpan = (startTime: string, endTime: string) => {
  const [startH, startM] = startTime.substring(0, 5).split(':').map(Number);
  const [endH, endM] = endTime.substring(0, 5).split(':').map(Number);
  
  const startMinutes = startH * 60 + startM;
  const endMinutes = endH * 60 + endM;
  const durationMinutes = endMinutes - startMinutes;
  
  // Each slot is 30 minutes, so divide by 30 and round up
  const slots = Math.ceil(durationMinutes / 30);
  return Math.max(1, slots);
};

// Find which time slot an entry should be placed in (using closest slot)
const getEntrySlot = (time: string): string => {
  const index = getTimeSlotIndex(time);
  return TIME_SLOTS[index] || TIME_SLOTS[0];
};

export function TimetableGrid({ entries, onEntryClick, onEmptyCellClick, viewMode, isAdmin = false }: TimetableGridProps) {
  const { t } = useLanguage();
  // Build a map of which entry should be displayed at each day/slot position
  // Key format: "dayOfWeek-slotTime"
  const cellMap: Record<string, { entry: TimetableEntry; rowSpan: number } | null> = {};
  
  // Initialize all cells as empty
  for (let day = 1; day <= 5; day++) {
    TIME_SLOTS.forEach(slot => {
      cellMap[`${day}-${slot}`] = null;
    });
  }

  // Place entries in the grid
  entries.forEach(entry => {
    const startSlot = getEntrySlot(entry.start_time);
    const startIndex = TIME_SLOTS.indexOf(startSlot);
    if (startIndex === -1) return;
    
    const span = calculateSlotSpan(entry.start_time, entry.end_time);
    const cellKey = `${entry.day_of_week}-${startSlot}`;
    
    // Place the entry at its starting position with rowSpan
    cellMap[cellKey] = { entry, rowSpan: span };
    
    // Mark all spanned cells as occupied (they won't render their own <td>)
    for (let i = 1; i < span; i++) {
      const spannedSlot = TIME_SLOTS[startIndex + i];
      if (spannedSlot) {
        cellMap[`${entry.day_of_week}-${spannedSlot}`] = { entry, rowSpan: 0 }; // rowSpan: 0 means "skip this cell"
      }
    }
  });

  const getEntryLabel = (entry: TimetableEntry) => {
    if (entry.entry_type === 'break') return 'Break';
    if (entry.entry_type === 'lunch') return 'Lunch';
    if (entry.entry_type === 'assembly') return 'Assembly';
    if (entry.entry_type === 'games') return 'Games';
    if (entry.entry_type === 'cocurricular') return entry.subject_name || 'Co-curricular';
    return entry.learning_area?.name || entry.subject_name || 'Lesson';
  };

  return (
    <div className="overflow-x-auto print:overflow-visible print:w-full">
      <style type="text/css" media="print">{t("\n        @page {\n          size: A4 landscape;\n          margin: 8mm;\n        }\n        @media print {\n          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }\n          table { page-break-inside: avoid; width: 100% !important; table-layout: fixed; }\n        }\n      ")}</style>
      <table className="w-full min-w-[900px] table-fixed border-collapse text-sm print:text-[10px]">
        <thead>
          <tr>
            <th className="border border-border bg-muted p-1 print:p-1 text-left font-medium w-[10%] print:w-[12%]">{t("Time")}</th>
            {DAYS.map((day, index) => (
              <th key={day} className="border border-border bg-muted p-1 print:p-1 text-center font-medium w-[18%] print:w-[17.6%]">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {TIME_SLOTS.map((slot) => (
            <tr key={slot} className="h-16">
              <td className="border border-border bg-muted/50 p-1 print:p-1 text-xs print:text-[9px] font-medium whitespace-nowrap">
                {formatTimeSlotRange(slot)}
              </td>
              {DAYS.map((day, dayIndex) => {
                const dayNum = dayIndex + 1;
                const cellKey = `${dayNum}-${slot}`;
                const cellData = cellMap[cellKey];
                
                // Skip cells that are covered by a rowSpan from above
                if (cellData && cellData.rowSpan === 0) {
                  return null;
                }

                const entry = cellData?.entry ?? null;
                const span = cellData?.rowSpan ?? 1;

                return (
                  <td
                    key={cellKey}
                    rowSpan={span}
                    className={cn(
                      "border border-border p-1 print:p-0 transition-colors h-16 min-h-16 align-top overflow-hidden",
                      isAdmin && "cursor-pointer",
                      entry && isAdmin && "hover:bg-accent/50",
                      !entry && isAdmin && "hover:bg-muted/50 group"
                    )}
                    style={{ height: span > 1 ? `${span * 64}px` : '64px' }}
                    onClick={() => {
                      if (entry) {
                        onEntryClick?.(entry);
                      } else if (isAdmin) {
                        onEmptyCellClick?.({ dayOfWeek: dayNum, startTime: slot });
                      }
                    }}
                  >
                    {entry ? (
                      <TooltipProvider>
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div
                              className={cn(
                                "rounded border p-1.5 print:p-0.5 h-full flex flex-col gap-0.5 justify-start overflow-hidden",
                                ENTRY_TYPE_COLORS[entry.entry_type] || ENTRY_TYPE_COLORS.lesson
                              )}
                            >
                              {/* Learning Area / Subject Name - Primary */}
                              <div className="font-semibold text-sm print:text-[9px] leading-tight line-clamp-2">
                                {getEntryLabel(entry)}
                              </div>
                              
                              {entry.entry_type !== 'break' && entry.entry_type !== 'lunch' && entry.entry_type !== 'assembly' && (
                                <>
                                  {/* Teacher Name */}
                                  {entry.teacher && (
                                    <div className="text-sm print:text-[9px] font-medium opacity-90 truncate flex items-center gap-1">
                                      <span className="print:hidden">👤</span>
                                      <span className="truncate">{entry.teacher.first_name} {entry.teacher.last_name}</span>
                                    </div>
                                  )}
                                  
                                  {/* Grade & Stream - for teacher view or general info */}
                                  {entry.grade && entry.stream && (
                                    <div className="text-sm print:text-[9px] font-medium opacity-85 truncate flex items-center gap-1">
                                      <span className="print:hidden">📚</span>
                                      <span className="truncate">{entry.grade.name} - {entry.stream.name}</span>
                                    </div>
                                  )}
                                  
                                  {/* Room */}
                                  {entry.room && (
                                    <div className="text-xs print:text-[7px] opacity-65 truncate flex items-center gap-0.5">
                                      <span className="print:hidden">📍</span>
                                      <span>{entry.room}</span>
                                    </div>
                                  )}
                                </>
                              )}
                              
                              {/* Time Display */}
                              <div className="text-xs print:text-[7px] opacity-70 mt-auto">
                                {formatTime(entry.start_time)} - {formatTime(entry.end_time)}
                              </div>
                              
                              {entry.entry_type === 'double_lesson' && (
                                <Badge variant="outline" className="text-[10px] print:text-[6px] mt-0.5 px-1 py-0 w-fit">

                                  {t("Double")}
                                </Badge>
                              )}
                            </div>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="max-w-[280px] p-3 print:hidden">
                            <div className="space-y-2">
                              <p className="font-semibold text-sm">{getEntryLabel(entry)}</p>
                              <div className="text-xs space-y-1 text-muted-foreground">
                                <p className="flex items-center gap-2">
                                  <span>🕐</span>
                                  <span>{formatTime(entry.start_time)} - {formatTime(entry.end_time)}</span>
                                </p>
                                {entry.teacher && (
                                  <p className="flex items-center gap-2">
                                    <span>👤</span>
                                    <span>{t("Teacher:")} {entry.teacher.first_name} {entry.teacher.last_name}</span>
                                  </p>
                                )}
                                {entry.grade && entry.stream && (
                                  <p className="flex items-center gap-2">
                                    <span>📚</span>
                                    <span>{t("Class:")} {entry.grade.name} - {entry.stream.name}</span>
                                  </p>
                                )}
                                {entry.room && (
                                  <p className="flex items-center gap-2">
                                    <span>📍</span>
                                    <span>{t("Room:")} {entry.room}</span>
                                  </p>
                                )}
                                {entry.entry_type && (
                                  <p className="flex items-center gap-2">
                                    <span>📋</span>
                                    <span>{t("Type:")} {entry.entry_type.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}</span>
                                  </p>
                                )}
                              </div>
                              {isAdmin && (
                                <p className="text-[10px] text-muted-foreground mt-2 pt-2 border-t">{t("Click to edit")}</p>
                              )}
                            </div>
                          </TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    ) : isAdmin ? (
                      <div className="h-full min-h-[64px] flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity print:hidden">
                        <div className="flex flex-col items-center gap-0.5 text-muted-foreground">
                          <Plus className="h-4 w-4" />
                          <span className="text-xs">{t("Add")}</span>
                        </div>
                      </div>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
