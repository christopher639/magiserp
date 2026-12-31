import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { azureApi } from "@/integrations/azure/client";
import { LEARNER_SESSION_KEY } from "@/constants/sessionKeys";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Loader2, Send, Bot, User, Sparkles, BookOpen, RotateCcw, Mic, MicOff, Volume2, VolumeX, BrainCircuit, MessageSquareMore } from "lucide-react";
import { toast } from "sonner";
import { useLanguage } from "@/contexts/LanguageContext";

interface Message {
  role: "user" | "assistant";
  content: string;
}

interface LearningArea {
  id: string;
  name: string;
  code: string;
}

interface LearningMaterial {
  id: string;
  title: string;
  summary: string | null;
  content: string;
  material_type: string;
  grade_name: string;
  stream_name: string | null;
}

type TutorMode = "revision" | "qa";

type SpeechRecognitionCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
};

type SpeechWindow = Window & {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
};

export default function LearnerAITutor() {
  const { t: translatePage } = useLanguage();
  const { user } = useAuth();
  const { schoolInfo } = usePublicSchoolInfo();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isInitializing, setIsInitializing] = useState(false);
  const [gradeName, setGradeName] = useState<string>("");
  const [selectedSubject, setSelectedSubject] = useState<LearningArea | null>(null);
  const [learningAreas, setLearningAreas] = useState<LearningArea[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [learnerLevel, setLearnerLevel] = useState<string>("No recent performance summary available yet.");
  const [mode, setMode] = useState<TutorMode>("revision");
  const [isLoadingAreas, setIsLoadingAreas] = useState(true);
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [speechEnabled, setSpeechEnabled] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const scrollAreaRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<InstanceType<SpeechRecognitionCtor> | null>(null);
  const lastSpokenMessageRef = useRef<string>("");

  const learnerData = user?.role === "learner" ? user.data : null;
  const learnerSessionToken = typeof window !== "undefined" ? localStorage.getItem(LEARNER_SESSION_KEY) : null;

  useEffect(() => {
    const fetchData = async () => {
      if (!learnerData?.id) return;
      
      setIsLoadingAreas(true);
      
      // Fetch grade name
      if (learnerData.current_grade_id) {
        const { data: gradeData } = await azureApi
          .from("grades")
          .select("name")
          .eq("id", learnerData.current_grade_id)
          .maybeSingle();
        if (gradeData) setGradeName(gradeData.name);
      }
      
      const { data: learnerAreaRows } = await azureApi
        .from("learner_learning_areas")
        .select("learning_area:learning_areas!inner(id, name, code)")
        .eq("learner_id", learnerData.id);

      const subjectMap = new Map<string, LearningArea>();

      (learnerAreaRows || []).forEach((row: any) => {
        if (row.learning_area) {
          subjectMap.set(row.learning_area.id, {
            id: row.learning_area.id,
            name: row.learning_area.name,
            code: row.learning_area.code,
          });
        }
      });

      if (subjectMap.size === 0 && learnerData.current_grade_id) {
        const { data: gradeAreaRows } = await azureApi
          .from("grade_learning_areas")
          .select("learning_area:learning_areas!inner(id, name, code)")
          .eq("grade_id", learnerData.current_grade_id);

        (gradeAreaRows || []).forEach((row: any) => {
          if (row.learning_area) {
            subjectMap.set(row.learning_area.id, {
              id: row.learning_area.id,
              name: row.learning_area.name,
              code: row.learning_area.code,
            });
          }
        });
      }

      setLearningAreas(Array.from(subjectMap.values()).sort((a, b) => a.name.localeCompare(b.name)));
      
      setIsLoadingAreas(false);
    };
    fetchData();
  }, [learnerData?.id, learnerData?.current_grade_id]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const speechWindow = window as SpeechWindow;
    const recognitionApi = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;
    setVoiceSupported(Boolean(recognitionApi || window.speechSynthesis));
  }, []);

  const learnerInfo = {
    name: learnerData ? `${learnerData.first_name} ${learnerData.last_name}` : "Student",
    grade: gradeName || "their grade",
    school: schoolInfo?.school_name || "School",
  };

  const materialPreview = useMemo(() => materials.slice(0, 3), [materials]);

  const loadSubjectContext = async (area: LearningArea) => {
    const [materialsResult, performanceResult] = await Promise.all([
      learnerSessionToken
        ? azureApi.rpc("get_learning_materials_for_learner_session", {
            p_session_token: learnerSessionToken,
            p_learning_area_id: area.id,
          })
        : Promise.resolve({ data: [], error: null }),
      azureApi
        .from("performance_records")
        .select("marks, remarks, exam_type")
        .eq("learner_id", learnerData?.id ?? "")
        .eq("learning_area_id", area.id)
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    if (materialsResult.error) throw materialsResult.error;
    if (performanceResult.error) throw performanceResult.error;

    const nextMaterials = (materialsResult.data as LearningMaterial[]) || [];
    const records = performanceResult.data || [];

    let performanceSummary = "No recent performance summary available yet.";
    if (records.length > 0) {
      const average = Math.round(
        records.reduce((sum, record) => sum + Number(record.marks || 0), 0) / records.length,
      );
      const latestRemark = records.find((record) => record.remarks)?.remarks;
      performanceSummary = `Average score in ${area.name}: ${average}%. ${
        latestRemark ? `Latest teacher remark: ${latestRemark}.` : ""
      } ${average >= 75 ? "Learner is performing strongly; increase challenge gently." : average >= 50 ? "Learner is developing well; reinforce key ideas before moving ahead." : "Learner needs step-by-step support, short explanations, and more guided practice."}`;
    }

    setMaterials(nextMaterials);
    setLearnerLevel(performanceSummary);

    return { nextMaterials, performanceSummary };
  };

  const startSession = async (area: LearningArea, nextMode: TutorMode = "revision") => {
    setSelectedSubject(area);
    setMessages([]);
    setIsInitializing(true);
    setMode(nextMode);
    
    try {
      const { nextMaterials, performanceSummary } = await loadSubjectContext(area);

      const { data, error } = await azureApi.functions.invoke("ai-tutor", {
        body: {
          messages: [],
          learnerInfo,
          subject: area.name,
          learnerLevel: performanceSummary,
          materials: nextMaterials,
          mode: nextMode,
        },
      });

      if (error) throw error;

      if (data?.message) {
        setMessages([{ role: "assistant", content: data.message }]);
      } else if (data?.error) {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error("Failed to initialize chat:", error);
      setMessages([
        {
          role: "assistant",
          content: `Hi ${learnerInfo.name}! Let's revise ${area.name}. Ask me a question or let me begin with a short multiple-choice revision exercise.`,
        },
      ]);
    } finally {
      setIsInitializing(false);
      inputRef.current?.focus();
    }
  };

  // Auto-scroll to bottom
  useEffect(() => {
    if (scrollAreaRef.current) {
      const scrollContainer = scrollAreaRef.current.querySelector('[data-radix-scroll-area-viewport]');
      if (scrollContainer) {
        scrollContainer.scrollTop = scrollContainer.scrollHeight;
      }
    }
  }, [messages]);

  useEffect(() => {
    if (!speechEnabled || typeof window === "undefined" || !window.speechSynthesis) return;
    const latestAssistantMessage = [...messages].reverse().find((message) => message.role === "assistant");

    if (!latestAssistantMessage || latestAssistantMessage.content === lastSpokenMessageRef.current) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(latestAssistantMessage.content);
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.lang = "en-US";
    window.speechSynthesis.speak(utterance);
    lastSpokenMessageRef.current = latestAssistantMessage.content;
  }, [messages, speechEnabled]);

  const sendMessage = async () => {
    if (!input.trim() || isLoading || !selectedSubject) return;

    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setIsLoading(true);

    try {
      const { data, error } = await azureApi.functions.invoke("ai-tutor", {
        body: {
          messages: [...messages, { role: "user", content: userMessage }],
          learnerInfo,
          subject: selectedSubject?.name || "General",
          learnerLevel,
          materials,
          mode,
        },
      });

      if (error) throw error;

      if (data?.message) {
        setMessages((prev) => [...prev, { role: "assistant", content: data.message }]);
      } else if (data?.error) {
        throw new Error(data.error);
      }
    } catch (error) {
      console.error("Failed to send message:", error);
      toast.error("Failed to get response. Please try again.");
    } finally {
      setIsLoading(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const toggleListening = () => {
    if (typeof window === "undefined") return;
    const speechWindow = window as SpeechWindow;
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (!Recognition) {
      toast.error("Voice input is not supported on this device.");
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const recognition = new Recognition();
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.lang = "en-US";
    recognition.onresult = (event) => {
      const transcript = Array.from(event.results)
        .map((result) => result[0]?.transcript || "")
        .join(" ")
        .trim();

      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}`.trim() : transcript));
      }
    };
    recognition.onerror = () => {
      toast.error("Could not capture your voice. Please try again.");
      setIsListening(false);
    };
    recognition.onend = () => setIsListening(false);
    recognition.start();
    recognitionRef.current = recognition;
    setIsListening(true);
  };

  const resetSession = () => {
    setSelectedSubject(null);
    setMessages([]);
    setMaterials([]);
    setLearnerLevel("No recent performance summary available yet.");
    setInput("");
  };

  if (!selectedSubject) {
    if (isLoadingAreas) {
      return (
        <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">{translatePage("Loading your subjects...")}</p>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] sm:min-h-[60vh] gap-4 sm:gap-6 px-3 sm:px-4">
        <div className="text-center">
          <div className="p-2 sm:p-3 rounded-full bg-primary/10 w-fit mx-auto mb-3 sm:mb-4">
            <Sparkles className="h-6 w-6 sm:h-8 sm:w-8 text-primary" />
          </div>
          <h1 className="text-xl font-bold mb-1 sm:mb-2">{translatePage("AI Tutor")}</h1>
          <p className="text-sm text-muted-foreground">

            {translatePage("Choose a learning area for revision, guided questions, or quick explanations.")}
          </p>
        </div>

        {learningAreas.length === 0 ? (
          <div className="text-center p-3 sm:p-4">
            <p className="text-sm text-muted-foreground">{translatePage("No learning areas found yet.")}</p>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">{translatePage("Your registered subjects will appear here when your class setup is ready.")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-3 w-full max-w-md">
            {learningAreas.map((area) => {
              return (
                <Button
                  key={area.id}
                  variant="outline"
                  className="h-auto py-3 sm:py-4 flex flex-col gap-1.5 sm:gap-2 hover:scale-[1.02] transition-transform"
                  onClick={() => startSession(area, "revision")}
                >
                  <div className="rounded-full bg-primary/10 p-1.5 text-primary sm:p-2">
                    <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </div>
                  <span className="text-xs sm:text-sm font-medium truncate max-w-full">{area.name}</span>
                  <span className="text-[10px] sm:text-xs opacity-70">{area.code}</span>
                </Button>
              );
            })}
          </div>
        )}

        <p className="text-[10px] sm:text-xs text-muted-foreground text-center max-w-sm px-2">

          {translatePage("The tutor uses your level and teacher notes for")} {gradeName || "your class"}.
        </p>
      </div>
    );
  }

  if (isInitializing) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="text-muted-foreground">{translatePage("Starting your")} {selectedSubject?.name}  {translatePage("session...")}</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-[calc(100vh-200px)] sm:h-[calc(100vh-180px)] md:h-[calc(100vh-140px)]">
      <div className="flex items-center justify-between gap-2 sm:gap-3 mb-3 sm:mb-4 pb-2 sm:pb-3 border-b">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="rounded-full bg-primary/10 p-1.5 text-primary sm:p-2">
            <BookOpen className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </div>
          <div className="min-w-0">
            <h1 className="text-base sm:text-lg font-semibold truncate">{selectedSubject?.name}  {translatePage("Tutor")}</h1>
            <p className="text-[10px] sm:text-xs text-muted-foreground">

              {translatePage("Practicing for")} {gradeName || "your grade"}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={resetSession} className="text-muted-foreground flex-shrink-0 h-8 px-2 sm:px-3">
          <RotateCcw className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          <span className="hidden sm:inline ml-1">{translatePage("Change Subject")}</span>
        </Button>
      </div>

      <div className="mb-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
        <Card className="border-border/60 bg-muted/20">
          <CardContent className="flex flex-col gap-3 p-3 sm:p-4">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={mode === "revision" ? "default" : "secondary"} className="gap-1">
                <BrainCircuit className="h-3 w-3" />

                {translatePage("Revision MCQ")}
              </Badge>
              <Badge variant="outline">{materials.length}  {translatePage("note")}{materials.length === 1 ? "" : "s"}</Badge>
            </div>
            <p className="text-xs sm:text-sm text-muted-foreground">{learnerLevel}</p>
            {materialPreview.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {materialPreview.map((material) => (
                  <Badge key={material.id} variant="secondary" className="max-w-full truncate">
                    {material.title}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-wrap gap-2 lg:justify-end">
          <Button variant={mode === "revision" ? "default" : "outline"} onClick={() => startSession(selectedSubject, "revision")}>
            <BrainCircuit className="mr-2 h-4 w-4" />

            {translatePage("MCQ Revision")}
          </Button>
          <Button variant={mode === "qa" ? "default" : "outline"} onClick={() => startSession(selectedSubject, "qa")}>
            <MessageSquareMore className="mr-2 h-4 w-4" />

            {translatePage("Ask Questions")}
          </Button>
        </div>
      </div>

      <ScrollArea ref={scrollAreaRef} className="flex-1 pr-4">
        <div className="space-y-4 pb-4">
          {messages.map((message, index) => (
            <div
              key={index}
              className={`flex gap-3 ${
                message.role === "user" ? "justify-end" : "justify-start"
              }`}
            >
            {message.role === "assistant" && (
                <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <Card
                className={`max-w-[85%] md:max-w-[80%] ${
                  message.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                }`}
              >
                <CardContent className="p-3 md:p-4">
                  <p className="text-base md:text-lg whitespace-pre-wrap leading-relaxed">{message.content}</p>
                </CardContent>
              </Card>
              {message.role === "user" && (
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-secondary flex items-center justify-center">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}
          {isLoading && (
            <div className="flex gap-3 justify-start">
              <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Bot className="h-4 w-4" />
              </div>
              <Card className="bg-muted">
                <CardContent className="p-3">
                  <div className="flex items-center gap-2">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm text-muted-foreground">{translatePage("Thinking...")}</span>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </ScrollArea>

      <div className="pt-3 sm:pt-4 border-t mt-auto">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>{mode === "revision" ? "Answer the MCQ or ask for help." : "Ask any question from this learning area."}</span>
          {voiceSupported && (
            <Button variant="ghost" size="sm" onClick={() => setSpeechEnabled((prev) => !prev)}>
              {speechEnabled ? <Volume2 className="mr-2 h-4 w-4" /> : <VolumeX className="mr-2 h-4 w-4" />}
              {speechEnabled ? "Voice on" : "Voice off"}
            </Button>
          )}
        </div>

        <div className="flex gap-2 items-end">
          <Textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder={voiceSupported ? "Type or speak your answer..." : "Type your answer..."}
            disabled={isLoading}
            className="min-h-[56px] flex-1 resize-none text-sm sm:text-base"
            rows={2}
          />
          {voiceSupported && (
            <Button
              type="button"
              variant="outline"
              onClick={toggleListening}
              disabled={isLoading}
              className="h-12 w-12 flex-shrink-0"
            >
              {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </Button>
          )}
          <Button
            onClick={sendMessage}
            disabled={!input.trim() || isLoading}
            size="icon"
            className="h-12 w-12 flex-shrink-0"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 sm:h-5 sm:w-5 animate-spin" />
            ) : (
              <Send className="h-4 w-4 sm:h-5 sm:w-5" />
            )}
          </Button>
        </div>
        <p className="text-[10px] sm:text-xs text-muted-foreground mt-1.5 sm:mt-2 text-center">

          {translatePage("AI help uses teacher notes when available. Always confirm important answers with your teachers.")}
        </p>
      </div>
    </div>
  );
}
