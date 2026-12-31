import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { usePublicSchoolInfo } from "@/hooks/usePublicSchoolInfo";
import { azureApi } from "@/integrations/azure/client";
import { useToast } from "@/hooks/use-toast";
import SchoolJsonLd from "@/components/SEO/SchoolJsonLd";
import PageMeta from "@/components/SEO/PageMeta";
import {
  GraduationCap, Users, BookOpen, Award, Phone, Mail, MapPin, Menu, X, User,
  Calendar, Heart, Target, Lightbulb, Quote, Send, Loader2, Star, Palette,
  Music, Trophy, Cpu, LogIn, ChevronRight, ArrowRight, Sparkles, Camera,
  ShieldCheck, Globe, CheckCircle2, Facebook, Twitter, Instagram, Youtube,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface Blog { id: string; title: string; description: string; image_url: string | null; likes_count: number; created_at: string; }
interface GalleryImage { id: string; title: string; description: string | null; image_url: string | null; category: string; media_type?: string; video_url?: string | null; is_hero_featured?: boolean; }

const DEFAULT_HERO_VIDEO_ID = "rJrIOjwL1yU";
function toYouTubeId(url?: string | null): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/|v\/))([\w-]{11})/);
  return m?.[1] ?? null;
}
function toYouTubeEmbed(url?: string | null, opts?: { autoplay?: boolean; jsapi?: boolean }): string {
  const id = toYouTubeId(url) ?? DEFAULT_HERO_VIDEO_ID;
  const auto = opts?.autoplay ? `autoplay=1&mute=1&loop=1&playlist=${id}&` : "";
  const jsapi = opts?.jsapi ? `enablejsapi=1&` : "";
  const origin = opts?.jsapi && typeof window !== "undefined" ? `origin=${encodeURIComponent(window.location.origin)}&` : "";
  return `https://www.youtube.com/embed/${id}?${auto}${jsapi}${origin}controls=1&modestbranding=1&rel=0&playsinline=1`;
}
interface Program { id: string; title: string; description: string | null; icon: string; color: string; }

const getVisitorId = (): string => {
  let v = localStorage.getItem("visitor_id");
  if (!v) { v = "v_" + Math.random().toString(36).substring(2) + Date.now().toString(36); localStorage.setItem("visitor_id", v); }
  return v;
};

const iconMap: Record<string, React.ComponentType<{ className?: string }>> = {
  BookOpen, GraduationCap, Award, Users, Lightbulb, Heart, Star, Palette, Music, Trophy, Cpu,
};

export default function Home() {
  const { t: translatePage } = useLanguage();
  const { schoolInfo } = usePublicSchoolInfo();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [contactForm, setContactForm] = useState({ name: "", email: "", phone: "", message: "" });
  const [submitting, setSubmitting] = useState(false);
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [galleryImages, setGalleryImages] = useState<GalleryImage[]>([]);
  const [galleryVideos, setGalleryVideos] = useState<GalleryImage[]>([]);
  const [heroVideo, setHeroVideo] = useState<GalleryImage | null>(null);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [likedBlogs, setLikedBlogs] = useState<Set<string>>(new Set());
  const [likingBlog, setLikingBlog] = useState<string | null>(null);
  const [selectedGalleryImage, setSelectedGalleryImage] = useState<GalleryImage | null>(null);
  const [applicationsOpen, setApplicationsOpen] = useState(true);
  const [learnersCount, setLearnersCount] = useState(0);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener("scroll", onScroll);
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    const trackVisit = async () => {
      try {
        await azureApi.from("page_visits").insert({
          visitor_id: getVisitorId(), page_path: "/", user_agent: navigator.userAgent,
        });
      } catch {}
    };
    trackVisit();
  }, []);

  useEffect(() => {
    (async () => {
      const { data } = await azureApi.from("blogs")
        .select("id, title, description, image_url, likes_count, created_at")
        .eq("is_published", true).order("likes_count", { ascending: false }).limit(3);
      setBlogs(data || []);
    })();
    const stored = localStorage.getItem("liked_blogs");
    if (stored) setLikedBlogs(new Set(JSON.parse(stored)));
  }, []);

  useEffect(() => {
    (async () => {
      const { data } = await azureApi.from("gallery_images")
        .select("id, title, description, image_url, category, media_type, video_url, is_hero_featured")
        .eq("is_published", true).order("display_order", { ascending: true });
      const all = (data || []) as GalleryImage[];
      const videos = all.filter((g) => g.media_type === "video" && g.video_url);
      const images = all.filter((g) => (g.media_type ?? "image") === "image" && g.image_url);
      setGalleryImages(images.slice(0, 8));
      setGalleryVideos(videos);
      setHeroVideo(videos.find((v) => v.is_hero_featured) ?? videos[0] ?? null);
    })();
  }, []);

  // Unmute hero video whenever it is visible on screen; mute when off-screen.
  // Uses the YouTube IFrame Player API. Browsers require a user gesture before
  // audio can play, so we also try to unmute on the first interaction.
  useEffect(() => {
    let player: any = null;
    let observer: IntersectionObserver | null = null;
    let cancelled = false;

    const loadApi = () => new Promise<any>((resolve) => {
      const w = window as any;
      if (w.YT && w.YT.Player) return resolve(w.YT);
      const prev = w.onYouTubeIframeAPIReady;
      w.onYouTubeIframeAPIReady = () => { prev?.(); resolve(w.YT); };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        document.body.appendChild(s);
      }
    });

    const setup = async () => {
      const YT = await loadApi();
      if (cancelled) return;
      const iframe = document.getElementById("hero-yt-player");
      if (!iframe) return;
      player = new YT.Player(iframe, {
        events: {
          onReady: (e: any) => {
            try { e.target.playVideo(); } catch {}
            observer = new IntersectionObserver((entries) => {
              entries.forEach((entry) => {
                if (!player) return;
                try {
                  if (entry.isIntersecting && entry.intersectionRatio > 0.25) {
                    player.unMute();
                    player.setVolume(80);
                    player.playVideo();
                  } else {
                    player.mute();
                  }
                } catch {}
              });
            }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
            observer.observe(iframe);

            const tryUnmute = () => {
              try { player.unMute(); player.setVolume(80); player.playVideo(); } catch {}
            };
            const gestureEvents = ["click", "touchstart", "keydown", "scroll"];
            const onGesture = () => {
              tryUnmute();
              gestureEvents.forEach((ev) => window.removeEventListener(ev, onGesture));
            };
            gestureEvents.forEach((ev) => window.addEventListener(ev, onGesture, { once: true, passive: true }));
          },
        },
      });
    };

    setup();
    return () => {
      cancelled = true;
      try { observer?.disconnect(); } catch {}
      try { player?.destroy?.(); } catch {}
    };
  }, [heroVideo?.id]);


  useEffect(() => {
    (async () => {
      const { data } = await azureApi.from("programs")
        .select("id, title, description, icon, color")
        .eq("is_active", true).order("display_order", { ascending: true });
      setPrograms(data || []);
    })();
  }, []);

  useEffect(() => {
    (async () => {
      const { data } = await azureApi.from("application_settings").select("applications_open").single();
      if (data) setApplicationsOpen(data.applications_open);
    })();
  }, []);

  useEffect(() => {
    const duration = 1800, target = 600;
    let raf: number, start: number | null = null;
    const step = (t: number) => {
      if (!start) start = t;
      const p = Math.min((t - start) / duration, 1);
      setLearnersCount(Math.floor(target * p));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  const handleLikeBlog = async (blogId: string) => {
    const vid = getVisitorId();
    setLikingBlog(blogId);
    try {
      if (likedBlogs.has(blogId)) {
        await (azureApi as any).rpc("unlike_blog", { p_blog_id: blogId, p_visitor_id: vid });
        const nl = new Set(likedBlogs); nl.delete(blogId); setLikedBlogs(nl);
        localStorage.setItem("liked_blogs", JSON.stringify([...nl]));
        setBlogs(blogs.map(b => b.id === blogId ? { ...b, likes_count: Math.max(0, b.likes_count - 1) } : b));
      } else {
        await azureApi.from("blog_likes").insert({ blog_id: blogId, visitor_id: vid });
        const nl = new Set(likedBlogs); nl.add(blogId); setLikedBlogs(nl);
        localStorage.setItem("liked_blogs", JSON.stringify([...nl]));
        setBlogs(blogs.map(b => b.id === blogId ? { ...b, likes_count: b.likes_count + 1 } : b));
      }
    } catch {
      toast({ title: translatePage("Error"), description: translatePage("Failed to update like"), variant: "destructive" });
    } finally { setLikingBlog(null); }
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactForm.name.trim() || !contactForm.email.trim() || !contactForm.message.trim() || !contactForm.phone.trim()) {
      toast({ title: translatePage("Error"), description: translatePage("Please fill in all required fields"), variant: "destructive" }); return;
    }
    if (contactForm.phone.length !== 9) {
      toast({ title: translatePage("Error"), description: translatePage("Please enter a valid 9-digit phone number"), variant: "destructive" }); return;
    }
    setSubmitting(true);
    try {
      const { error } = await azureApi.from("contact_messages").insert({
        name: contactForm.name.trim(), email: contactForm.email.trim(),
        phone: "+254" + contactForm.phone, message: contactForm.message.trim(),
      });
      if (error) throw error;
      try {
        await azureApi.functions.invoke("send-contact-confirmation", {
          body: { name: contactForm.name.trim(), email: contactForm.email.trim(), message: contactForm.message.trim() },
        });
      } catch {}
      toast({ title: translatePage("Message Sent!"), description: translatePage("Thank you for contacting us.") });
      setContactForm({ name: "", email: "", phone: "", message: "" });
    } catch {
      toast({ title: translatePage("Error"), description: translatePage("Failed to send message."), variant: "destructive" });
    } finally { setSubmitting(false); }
  };

  const navLinks = [
    { name: "Home", href: "#home" },
    { name: "About", href: "#about" },
    { name: "Academics", href: "#programs" },
    { name: "Admissions", href: "#admissions" },
    { name: "Student Life", href: "#student-life" },
    { name: "Gallery", href: "#gallery" },
    { name: "News", href: "#news" },
    { name: "Contact", href: "#contact" },
  ];

  const testimonials = [
    { name: "Mary Wanjiku", role: "Parent of Grade 5 Student", content: "My daughter has thrived here. The teachers genuinely care about each child's progress.", avatar: "MW" },
    { name: "James Omondi", role: "Parent of Two Students", content: "I've seen remarkable improvement in their academics and confidence. Highly recommended!", avatar: "JO" },
    { name: "Grace Muthoni", role: "Parent of Grade 3 Student", content: "The holistic approach helped my son develop not just academically but in character.", avatar: "GM" },
  ];

  const whyChoose = [
    { icon: Award, title: "Academic Excellence", desc: "Consistently top-ranking results and a rigorous CBC-aligned curriculum." },
    { icon: ShieldCheck, title: "Safe Boarding", desc: "Secure, supervised residences with 24/7 pastoral care." },
    { icon: Users, title: "Dedicated Faculty", desc: "Qualified, experienced teachers committed to every learner." },
    { icon: Globe, title: "Global Outlook", desc: "Character formation and skills for a modern, connected world." },
  ];

  const coreValues = ["Integrity", "Excellence", "Respect", "Discipline", "Innovation", "Service"];

  const stats = [
    { label: "Learners", value: `${learnersCount >= 600 ? "600+" : learnersCount}` },
    { label: "Qualified Staff", value: "30+" },
  ];


  return (
    <div className="min-h-screen bg-background text-foreground font-sans">
      <PageMeta
        title={schoolInfo?.school_name || "School"}
        description={schoolInfo?.mission || "A premier boarding school delivering academic excellence, character formation and holistic development."}
        canonical="https://samge.sc.ke/"
        keywords="MAGIS SCHOOL, Kenya school, quality education, CBC curriculum, boarding school"
      />
      <SchoolJsonLd />

      {/* NAVIGATION */}
      <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? "bg-background/95 backdrop-blur-xl shadow-md border-b border-border" : "bg-background/70 backdrop-blur-md"}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 md:h-20">
            <Link to="/" className="flex items-center gap-3">
              {schoolInfo?.logo_url ? (
                <div className="h-12 w-12 md:h-16 md:w-16 lg:h-20 lg:w-20 overflow-hidden shadow-sm bg-white/80 ring-0">
                  <img src={schoolInfo.logo_url} alt={translatePage("School Logo")} className="h-full w-full object-contain" />
                </div>
              ) : (
                <div className="h-12 w-12 md:h-16 md:w-16 lg:h-20 lg:w-20 bg-primary rounded-full flex items-center justify-center shadow-sm">
                  <GraduationCap className="h-5 w-5 md:h-6 md:w-6 lg:h-7 lg:w-7 text-primary-foreground" />
                </div>
              )}
              <div className="leading-tight">
                <h1 className="text-sm md:text-base font-bold text-foreground">{schoolInfo?.school_name || "School"}</h1>
                {schoolInfo?.motto && schoolInfo.motto.trim().toLowerCase() !== "we build for the future" && (
                  <p className="hidden sm:block text-[11px] text-muted-foreground italic">{schoolInfo.motto}</p>
                )}
              </div>
            </Link>

            <nav className="hidden lg:flex items-center gap-1">
              {navLinks.map(l => (
                <a key={l.name} href={l.href}
                  className="relative px-3 py-2 text-sm font-medium text-foreground/80 hover:text-primary transition-colors after:absolute after:left-3 after:right-3 after:-bottom-0.5 after:h-0.5 after:bg-primary after:scale-x-0 hover:after:scale-x-100 after:transition-transform after:origin-left">
                  {l.name}
                </a>
              ))}
            </nav>

            <div className="flex items-center gap-2">
              <Link to="/auth" className="hidden sm:block">
                <Button size="sm" variant="outline" className="rounded-full gap-1.5 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground">
                  <User className="h-4 w-4" />  {translatePage("Parent Portal")}
                </Button>
              </Link>
              {applicationsOpen && (
                <Link to="/apply" className="hidden md:block">
                  <Button size="sm" className="rounded-full gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm">

                    {translatePage("Apply Now")} <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
              )}
              <Link to="/auth" className="hidden md:block">
                <Button size="sm" variant="outline" className="rounded-full gap-1.5 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground">

                  {translatePage("Check Results")} <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Button variant="ghost" size="icon" className="lg:hidden h-9 w-9 rounded-full text-foreground" onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </Button>
            </div>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="lg:hidden bg-background border-b border-border shadow-lg">
            <nav className="flex flex-col py-3 px-4 gap-0.5">
              {navLinks.map(l => (
                <a key={l.name} href={l.href} onClick={() => setMobileMenuOpen(false)}
                  className="py-2.5 px-3 text-sm font-medium text-foreground/80 hover:text-primary hover:bg-primary/5 rounded-lg transition-colors">
                  {l.name}
                </a>
              ))}
              <div className="pt-3 mt-2 border-t border-border grid grid-cols-2 gap-2">
                <Link to="/auth" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" className="w-full gap-1.5 rounded-full border-primary/30 text-primary"><User className="h-4 w-4" />{translatePage("Portal")}</Button>
                </Link>
                {applicationsOpen && (
                  <Link to="/apply" onClick={() => setMobileMenuOpen(false)}>
                    <Button className="w-full gap-1.5 rounded-full">{translatePage("Apply")} <ArrowRight className="h-4 w-4" /></Button>
                  </Link>
                )}
              </div>
            </nav>
          </div>
        )}
      </header>

      {/* HERO — no bg image; two images arranged */}
      <section id="home" className="relative pt-28 md:pt-36 pb-16 md:pb-24 overflow-hidden bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid md:grid-cols-12 gap-10 items-center relative">
          {/* Video: top on mobile, right on desktop */}
          <div className="md:col-span-5 relative flex flex-col gap-3 items-start">
            <div className="w-full max-h-[20rem] aspect-video rounded-xl overflow-hidden bg-black">
              <iframe
                id="hero-yt-player"
                key={heroVideo?.id ?? "default-hero"}
                className="w-full h-full"
                src={toYouTubeEmbed(heroVideo?.video_url, { autoplay: true, jsapi: true })}
                title={heroVideo?.title || "MAGIS SCHOOL"}
                allow="autoplay; encrypted-media; picture-in-picture"
                allowFullScreen
              />
            </div>
            {galleryVideos.length > 0 && (
              <div className="w-full flex items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground truncate">
                  {heroVideo?.title || "Featured video"}
                </p>
                <a href="#videos" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">

                  {translatePage("Magis Choir · More")} <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Text + CTAs + stats */}
          <div className="md:col-span-7 space-y-8">
            <div className="space-y-5">
              <h2 className="text-4xl md:text-5xl lg:text-6xl font-bold tracking-tight leading-[1.1] text-foreground">

                {translatePage("We Build")}<br />
                <span className="text-primary">{translatePage("For The Future")}</span>
              </h2>
              <p className="text-base md:text-lg text-muted-foreground max-w-xl leading-relaxed">
                {schoolInfo?.mission || "Welcome to " + (schoolInfo?.school_name || "our school") + " — where academic rigour meets holistic development in a nurturing boarding environment."}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:gap-3">
              {applicationsOpen && (
                <Link to="/apply">
                  <Button size="lg" className="w-full rounded-full gap-1.5 bg-primary text-primary-foreground hover:bg-primary/90 hover:shadow-[0_10px_30px_-10px_hsl(var(--primary)/0.5)] transition-all px-3 sm:w-auto sm:gap-2 sm:px-7">
                    <GraduationCap className="h-5 w-5" />  {translatePage("Apply Now")}
                  </Button>
                </Link>
              )}
              <Link to="/auth">
                <Button size="lg" variant="outline" className="w-full rounded-full gap-1.5 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground px-3 sm:w-auto sm:gap-2 sm:px-7">
                  <User className="h-5 w-5" />  {translatePage("Check Results")}
                </Button>
              </Link>
              <a href="#contact">
                <Button size="lg" variant="outline" className="rounded-full gap-2 border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground px-7">
                  <Mail className="h-5 w-5" />  {translatePage("Contact Us")}
                </Button>
              </a>
              <a href="#programs">
                <Button size="lg" variant="ghost" className="rounded-full gap-2 text-foreground hover:text-primary px-6">

                  {translatePage("Explore Programs")} <ChevronRight className="h-5 w-5" />
                </Button>
              </a>
            </div>

            <div className="grid grid-cols-2 gap-4 pt-6 border-t border-border sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4">
              {stats.map(s => (
                <div key={s.label} className="text-center sm:text-center">
                  <p className="text-2xl md:text-3xl font-bold text-primary">{s.value}</p>
                  <p className="text-[10px] sm:text-[11px] md:text-xs text-muted-foreground uppercase tracking-wider mt-1">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* PRINCIPAL'S WELCOME */}
      {schoolInfo?.director_name && (
        <section className="py-16 md:py-24 bg-muted/40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid md:grid-cols-5 gap-10 items-center">
              <div className="md:col-span-2">
                {schoolInfo.director_photo_url ? (
                  <img src={schoolInfo.director_photo_url} alt={schoolInfo.director_name}
                    className="w-full aspect-square object-cover rounded-3xl shadow-xl ring-4 ring-white" />
                ) : (
                  <div className="w-full aspect-square rounded-3xl bg-primary/10 flex items-center justify-center">
                    <Users className="h-20 w-20 text-primary" />
                  </div>
                )}
              </div>
              <div className="md:col-span-3">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4">
                  <Quote className="h-3 w-3" />  {translatePage("Principal's Welcome")}
                </div>
                <h3 className="text-2xl md:text-3xl font-bold text-foreground mb-4">{translatePage("A Message From Our Leadership")}</h3>
                <p className="text-muted-foreground leading-relaxed italic text-base md:text-lg mb-5">
                  "{schoolInfo.director_message || "Welcome to our school. We are committed to providing the best education for your children in a nurturing environment that inspires lifelong learning."}"
                </p>
                <div className="flex items-center gap-4 pt-4 border-t border-border">
                  <div>
                    <p className="font-bold text-foreground">{schoolInfo.director_name}</p>
                    {schoolInfo.director_qualification && <p className="text-sm text-muted-foreground">{schoolInfo.director_qualification}</p>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* ABOUT + VISION/MISSION/VALUES */}
      <section id="about" className="py-10 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-10 lg:mb-12 lg:flex lg:items-center lg:justify-between lg:gap-8">
            <div className="mb-4 lg:mb-0 lg:max-w-xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4">
                <Target className="h-3 w-3" />  {translatePage("About Our School")}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground">{translatePage("Shaping Tomorrow's Leaders Today")}</h2>
            </div>
            <p className="text-muted-foreground text-base md:text-lg lg:max-w-2xl lg:text-left">

              {translatePage("We combine academic rigour, character formation and personal mentorship to help every learner become confident, compassionate and prepared for the world.")}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: Target, title: "Our Mission", body: schoolInfo?.mission || "To provide holistic, quality education that empowers every learner." },
              { icon: Lightbulb, title: "Our Vision", body: schoolInfo?.vision || "To be a centre of academic excellence and character formation." },
              { icon: Heart, title: "Core Values", body: schoolInfo?.core_values || coreValues.join(" • ") },
            ].map(({ icon: Icon, title, body }) => (
              <Card key={title} className="border border-border rounded-2xl hover:shadow-xl hover:-translate-y-1 transition-all duration-300 bg-card">
                <CardContent className="p-6 md:p-8">
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center text-primary">
                      <Icon className="h-7 w-7" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-lg font-bold text-foreground mb-2">{title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{body}</p>
                    </div>
                  </div>
                  <div className="mt-5 h-1 w-12 bg-accent rounded-full" />
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Core values chips */}
          <div className="mt-12 flex flex-wrap justify-center gap-2">
            {coreValues.map(v => (
              <span key={v} className="px-4 py-1.5 rounded-full bg-card border border-border text-sm font-medium text-foreground/80 hover:border-primary hover:text-primary transition-colors">
                {v}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE US */}
      <section className="py-10 md:py-16 bg-muted/40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="mb-12 lg:flex lg:items-end lg:justify-between lg:gap-8">
            <div className="text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/20 text-[hsl(43_80%_30%)] text-xs font-semibold mb-4">
                <Star className="h-3 w-3 fill-current" />  {translatePage("Why Choose Us")}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground">{translatePage("Every Reason to Belong")}</h2>
            </div>
            <p className="mt-3 text-muted-foreground text-base lg:mt-0 lg:max-w-xl lg:text-left">{translatePage("Discover what makes our school the trusted choice for families.")}</p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {whyChoose.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="group bg-card rounded-2xl border border-border p-6 hover:border-primary hover:shadow-lg transition-all">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center text-primary">
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-foreground mb-2">{title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{desc}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ACADEMIC PROGRAMS */}
      <section id="programs" className="py-10 md:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-12">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-3">
                <BookOpen className="h-3 w-3" />  {translatePage("Academic Programs")}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground">{translatePage("Departments &amp; Programs")}</h2>
              <p className="text-muted-foreground mt-2 max-w-2xl">{translatePage("Comprehensive CBC-aligned learning across academics, arts, sports and technology.")}</p>
            </div>
          </div>

          {programs.length > 0 ? (
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {programs.slice(0, 6).map(p => {
                const Icon = iconMap[p.icon] || BookOpen;
                return (
                  <Card key={p.id} className="group border border-border rounded-2xl overflow-hidden bg-card transition-all duration-300 hover:-translate-y-0.5">
                    <div className="h-1.5 bg-primary group-hover:bg-accent transition-colors" />
                    <CardContent className="p-7">
                      <div className="h-12 w-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-4 group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
                        <Icon className="h-6 w-6" />
                      </div>
                      <h3 className="text-lg font-bold text-foreground mb-2">{p.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed line-clamp-3">{p.description}</p>
                      <div className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary group-hover:gap-2 transition-all">

                        {translatePage("Learn more")} <ArrowRight className="h-4 w-4" />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : (
            <div className="text-center py-16 bg-muted rounded-2xl">
              <BookOpen className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
              <p className="text-muted-foreground">{translatePage("Programs will appear here soon.")}</p>
            </div>
          )}
        </div>
      </section>

      {/* ADMISSIONS */}
      <section id="admissions" className="py-10 md:py-16 bg-primary text-primary-foreground relative overflow-hidden">
        <div className="absolute inset-0 opacity-10" style={{ backgroundImage: `radial-gradient(circle at 20% 20%, white 1px, transparent 1px), radial-gradient(circle at 80% 80%, white 1px, transparent 1px)`, backgroundSize: '40px 40px' }} />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent text-accent-foreground text-xs font-semibold mb-4">
                <GraduationCap className="h-3 w-3" />  {translatePage("Admissions")} {applicationsOpen ? "Open" : "Closed"}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold mb-4 leading-tight">{translatePage("Begin Your Child's Journey With Us")}</h2>
              <p className="text-primary-foreground/85 text-base md:text-lg mb-6 leading-relaxed">

                {translatePage("Join a community that values excellence, discipline and character. Applications for the coming term are")} {applicationsOpen ? "now open" : "currently closed"}.
              </p>
              <ul className="space-y-2.5 mb-8">
                {["Simple online application", "Personal admissions guidance", "Scholarship opportunities available"].map(t => (
                  <li key={t} className="flex items-center gap-3 text-primary-foreground/95">
                    <CheckCircle2 className="h-5 w-5 text-accent flex-shrink-0" /> <span className="text-sm">{t}</span>
                  </li>
                ))}
              </ul>
              <div className="flex flex-wrap gap-3">
                {applicationsOpen && (
                  <Link to="/apply">
                    <Button size="lg" className="rounded-full bg-accent text-accent-foreground hover:bg-accent/90 gap-2 px-7 shadow-lg">

                      {translatePage("Apply Online")} <ArrowRight className="h-5 w-5" />
                    </Button>
                  </Link>
                )}
                <a href="#contact">
                  <Button size="lg" variant="outline" className="rounded-full border-white/40 bg-white/10 text-primary-foreground hover:bg-white hover:text-primary gap-2 px-7 backdrop-blur">

                    {translatePage("Book a Visit")}
                  </Button>
                </a>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {[
                { icon: Calendar, label: "Enquire", step: "01" },
                { icon: BookOpen, label: "Apply", step: "02" },
                { icon: Users, label: "Interview", step: "03" },
                { icon: GraduationCap, label: "Enrol", step: "04" },
              ].map(s => (
                <div key={s.step} className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-6 hover:bg-white/15 transition-colors">
                  <p className="text-accent font-bold text-2xl mb-3">{s.step}</p>
                  <s.icon className="h-7 w-7 mb-3 text-accent" />
                  <p className="font-semibold text-lg">{s.label}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* STUDENT LIFE / GALLERY */}
      {galleryImages.length > 0 && (
        <section id="student-life" className="py-16 md:py-24">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12 max-w-2xl mx-auto">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4">
                <Camera className="h-3 w-3" />  {translatePage("Student Life &amp; Gallery")}
              </div>
              <h2 id="gallery" className="text-3xl md:text-4xl font-bold text-foreground mb-3">{translatePage("Life at Our School")}</h2>
              <p className="text-muted-foreground">{translatePage("Learning, friendship and growth captured in every moment.")}</p>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {galleryImages.map((img, i) => (
                <button key={img.id} onClick={() => setSelectedGalleryImage(img)}
                  className={`group relative overflow-hidden rounded-2xl shadow-md hover:shadow-2xl transition-all ${i % 5 === 0 ? "md:row-span-2 aspect-square md:aspect-auto" : "aspect-square"}`}>
                  <img src={img.image_url} alt={img.title} className="absolute inset-0 h-full w-full object-cover group-hover:scale-110 transition-transform duration-700" />
                  <div className="absolute inset-0 bg-foreground/70 opacity-0 group-hover:opacity-100 transition-opacity">
                    <div className="absolute bottom-0 left-0 right-0 p-4 text-background">
                      <p className="font-semibold text-sm truncate">{img.title}</p>
                      <p className="text-xs opacity-80 capitalize">{img.category}</p>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* VIDEOS / MAGIS MUSIC ALMA */}
      {galleryVideos.length > 0 && (
        <section id="videos" className="py-16 md:py-24 bg-background">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-12 max-w-2xl mx-auto">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4">
                <Music className="h-3 w-3" />  {translatePage("Magis Choir")}
              </div>
              <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-3">{translatePage("Watch More Videos")}</h2>
              <p className="text-muted-foreground">{translatePage("Performances, events and moments from our school.")}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {galleryVideos.map((v) => (
                <div key={v.id} className="space-y-3">
                  <div className="w-full aspect-video rounded-xl overflow-hidden border border-border bg-black">
                    <iframe
                      className="w-full h-full"
                      src={toYouTubeEmbed(v.video_url)}
                      title={v.title || "MAGIS SCHOOL"}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                  <div className="px-1">
                    <p className="font-semibold text-foreground truncate">{v.title}</p>
                    {v.description && <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{v.description}</p>}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}


      {selectedGalleryImage && (
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4" onClick={() => setSelectedGalleryImage(null)}>
          <div className="relative max-w-5xl w-full max-h-[90vh]">
            <button onClick={() => setSelectedGalleryImage(null)} className="absolute -top-12 right-0 text-white/80 hover:text-white">
              <X className="h-7 w-7" />
            </button>
            <img src={selectedGalleryImage.image_url} alt={selectedGalleryImage.title} className="w-full h-auto max-h-[80vh] object-contain rounded-xl shadow-2xl" />
            <div className="mt-4 text-center">
              <h3 className="text-white text-xl font-bold">{selectedGalleryImage.title}</h3>
              {selectedGalleryImage.description && <p className="text-white/70 mt-1">{selectedGalleryImage.description}</p>}
            </div>
          </div>
        </div>
      )}

      {/* NEWS */}
      {blogs.length > 0 && (
        <section id="news" className="py-16 md:py-24 bg-muted/40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
              <div>
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-3">
                  <Sparkles className="h-3 w-3" />  {translatePage("Latest News")}
                </div>
                <h2 className="text-3xl md:text-4xl font-bold text-foreground">{translatePage("News &amp; Events")}</h2>
              </div>
              <Link to="/blogs" className="hidden md:inline-flex">
                <Button variant="outline" className="rounded-full border-primary/30 text-primary hover:bg-primary hover:text-primary-foreground gap-2">

                  {translatePage("All Articles")} <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
            <div className="grid md:grid-cols-3 gap-6">
              {blogs.map(blog => (
                <Card key={blog.id} className="group overflow-hidden border border-border bg-card rounded-2xl hover:shadow-xl transition-all cursor-pointer" onClick={() => navigate(`/blog/${blog.id}`)}>
                  {blog.image_url && (
                    <div className="aspect-[16/10] overflow-hidden bg-muted">
                      <img src={blog.image_url} alt={blog.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500" />
                    </div>
                  )}
                  <CardContent className="p-6">
                    <div className="flex items-center justify-between mb-3">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5" />
                        {new Date(blog.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); handleLikeBlog(blog.id); }} disabled={likingBlog === blog.id}
                        className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition ${likedBlogs.has(blog.id) ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground hover:bg-primary/10 hover:text-primary"}`}>
                        <Heart className={`h-3.5 w-3.5 ${likedBlogs.has(blog.id) ? "fill-current" : ""}`} />{blog.likes_count}
                      </button>
                    </div>
                    <h3 className="font-bold text-foreground mb-2 line-clamp-2 group-hover:text-primary transition-colors">{blog.title}</h3>
                    <p className="text-sm text-muted-foreground line-clamp-3">{blog.description}</p>
                    <div className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">

                      {translatePage("Read more")} <ArrowRight className="h-4 w-4" />
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* TESTIMONIALS */}
      <section className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-12 max-w-2xl mx-auto">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-accent/20 text-[hsl(43_80%_30%)] text-xs font-semibold mb-4">
              <Star className="h-3 w-3 fill-current" />  {translatePage("Testimonials")}
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-3">{translatePage("Trusted by Parents")}</h2>
            <p className="text-muted-foreground">{translatePage("Stories from families in our community.")}</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {testimonials.map((t, i) => (
              <Card key={i} className="border border-border rounded-2xl bg-card hover:shadow-xl transition-all">
                <CardContent className="p-7">
                  <Quote className="h-8 w-8 text-primary/30 mb-4" />
                  <p className="text-muted-foreground italic leading-relaxed mb-6">"{t.content}"</p>
                  <div className="flex items-center gap-3 pt-4 border-t border-border">
                    <div className="h-11 w-11 rounded-full bg-primary text-primary-foreground flex items-center justify-center font-bold">{t.avatar}</div>
                    <div>
                      <p className="font-semibold text-foreground text-sm">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.role}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="py-16 md:py-24 bg-muted/40">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4">
              <Lightbulb className="h-3 w-3" />  {translatePage("FAQ")}
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground">{translatePage("Frequently Asked Questions")}</h2>
          </div>
          <div className="space-y-3">
            {[
              { q: "What curriculum does the school offer?", a: "We follow the Kenyan CBC curriculum with a strong focus on academic rigour, character formation and co-curricular development." },
              { q: "Do you offer boarding facilities?", a: "Yes. We provide modern, safe and supervised boarding for both boys and girls with 24/7 pastoral care." },
              { q: "How do I apply?", a: "Click Apply Now, complete the online application and our admissions team will guide you through the next steps." },
              { q: "How do I check results?", a: <span>{translatePage("Parents and guardians can log in to the school portal to view their learner’s results, term reports, performance summaries, and academic progress. Use the")} <a href="/auth" className="font-medium text-primary underline underline-offset-2 hover:text-primary/80">{translatePage("Login")}</a>  {translatePage("link to access the portal securely.")}</span> },
            ].map((f, i) => (
              <details key={i} className="group bg-card rounded-2xl border border-border overflow-hidden">
                <summary className="cursor-pointer list-none p-5 flex items-center justify-between gap-4 hover:bg-primary/5 transition-colors">
                  <span className="font-semibold text-foreground">{f.q}</span>
                  <ChevronRight className="h-5 w-5 text-primary group-open:rotate-90 transition-transform flex-shrink-0" />
                </summary>
                <div className="px-5 pb-5 text-sm text-muted-foreground leading-relaxed">{f.a}</div>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* CONTACT */}
      <section id="contact" className="py-16 md:py-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-4">
              <Mail className="h-3 w-3" />  {translatePage("Get in Touch")}
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground mb-4">{translatePage("Let's Talk")}</h2>
            <p className="text-muted-foreground mb-8">{translatePage("Have questions? We'd love to hear from you.")}</p>
            <div className="space-y-3">
              {schoolInfo?.address && (
                <div className="flex items-start gap-4 p-4 bg-card rounded-2xl border border-border hover:border-primary/40 transition-colors">
                  <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0"><MapPin className="h-5 w-5 text-primary" /></div>
                  <div><p className="font-semibold text-foreground">{translatePage("Address")}</p><p className="text-sm text-muted-foreground">{schoolInfo.address}</p></div>
                </div>
              )}
              {schoolInfo?.phone && (
                <div className="flex items-start gap-4 p-4 bg-card rounded-2xl border border-border hover:border-primary/40 transition-colors">
                  <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0"><Phone className="h-5 w-5 text-primary" /></div>
                  <div><p className="font-semibold text-foreground">{translatePage("Phone")}</p><p className="text-sm text-muted-foreground">{schoolInfo.phone}</p></div>
                </div>
              )}
              {schoolInfo?.email && (
                <div className="flex items-start gap-4 p-4 bg-card rounded-2xl border border-border hover:border-primary/40 transition-colors">
                  <div className="h-11 w-11 rounded-xl bg-primary/10 flex items-center justify-center flex-shrink-0"><Mail className="h-5 w-5 text-primary" /></div>
                  <div><p className="font-semibold text-foreground">{translatePage("Email")}</p><p className="text-sm text-muted-foreground">{schoolInfo.email}</p></div>
                </div>
              )}
            </div>
          </div>

          <Card className="border border-border rounded-2xl bg-card shadow-none">
            <CardContent className="p-6 md:p-8">
              <h3 className="text-xl font-bold text-foreground mb-5">{translatePage("Send us a Message")}</h3>
              <form onSubmit={handleContactSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="name">{translatePage("Full Name *")}</Label>
                  <Input id="name" value={contactForm.name} onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })} placeholder={translatePage("Your full name")} className="h-11 rounded-xl" />
                </div>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="email">{translatePage("Email *")}</Label>
                    <Input id="email" type="email" value={contactForm.email} onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })} placeholder={translatePage("your@email.com")} className="h-11 rounded-xl" />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="phone">{translatePage("Phone *")}</Label>
                    <div className="flex">
                      <div className="flex items-center px-3 border border-r-0 rounded-l-xl bg-muted text-muted-foreground text-sm font-medium">+254</div>
                      <Input id="phone" value={contactForm.phone} onChange={(e) => setContactForm({ ...contactForm, phone: e.target.value.replace(/\D/g, "").slice(0, 9) })} placeholder={translatePage("7XX XXX XXX")} className="rounded-l-none h-11" maxLength={9} />
                    </div>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="message">{translatePage("Message *")}</Label>
                  <Textarea id="message" value={contactForm.message} onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })} placeholder={translatePage("How can we help?")} rows={4} className="rounded-xl resize-none" />
                </div>
                <Button type="submit" size="lg" disabled={submitting} className="w-full rounded-xl gap-2 bg-primary hover:bg-primary/90">
                  {submitting ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}  {translatePage("Send Message")}
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-sidebar text-sidebar-foreground pt-16 pb-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-4 gap-10 mb-12">
            <div className="md:col-span-1">
              <div className="flex items-center gap-3 mb-4">
                {schoolInfo?.logo_url ? (
                  <div className="h-12 w-12 overflow-hidden bg-card p-0.5"><img src={schoolInfo.logo_url} alt={translatePage("School Logo")} className="h-full w-full object-contain" /></div>
                ) : (
                  <div className="h-12 w-12 rounded-full bg-accent flex items-center justify-center"><GraduationCap className="h-6 w-6 text-sidebar" /></div>
                )}
                <div>
                  <p className="font-bold">{schoolInfo?.school_name || "MAGIS SCHOOL"}</p>
                </div>
              </div>
              <p className="text-sm text-white/70 leading-relaxed">{translatePage("Excellence in education, character and service.")}</p>
              <div className="flex gap-3 mt-5">
                {[Facebook, Twitter, Instagram, Youtube].map((I, i) => (
                  <a key={i} href="#" className="h-9 w-9 rounded-full bg-white/10 hover:bg-accent hover:text-sidebar flex items-center justify-center transition-colors"><I className="h-4 w-4" /></a>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold mb-4 text-accent">{translatePage("Quick Links")}</h4>
              <ul className="space-y-2 text-sm">
                {navLinks.slice(0, 6).map(l => (
                  <li key={l.name}><a href={l.href} className="text-white/70 hover:text-accent transition-colors">{l.name}</a></li>
                ))}
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-4 text-accent">{translatePage("Portals")}</h4>
              <ul className="space-y-2 text-sm">
                <li><Link to="/auth" className="text-white/70 hover:text-accent transition-colors">{translatePage("Parent / Learner Portal")}</Link></li>
                <li><Link to="/apply" className="text-white/70 hover:text-accent transition-colors">{translatePage("Admissions Application")}</Link></li>
                <li><Link to="/blogs" className="text-white/70 hover:text-accent transition-colors">{translatePage("News &amp; Blog")}</Link></li>
                <li><Link to="/privacy-policy" className="text-white/70 hover:text-accent transition-colors">{translatePage("Privacy Policy")}</Link></li>
              </ul>
            </div>

            <div>
              <h4 className="font-semibold mb-4 text-accent">{translatePage("Newsletter")}</h4>
              <p className="text-sm text-white/70 mb-3">{translatePage("Get school news in your inbox.")}</p>
              <form onSubmit={(e) => { e.preventDefault(); toast({ title: translatePage("Subscribed"), description: translatePage("Thanks for joining our newsletter.") }); }} className="flex gap-2">
                <Input type="email" required placeholder={translatePage("Your email")} className="h-10 rounded-lg bg-white/10 border-white/20 text-white placeholder:text-white/50" />
                <Button type="submit" size="sm" className="rounded-lg bg-accent text-sidebar hover:bg-accent/90">{translatePage("Join")}</Button>
              </form>
              {schoolInfo?.phone && <p className="mt-4 text-sm text-white/70 flex items-center gap-2"><Phone className="h-4 w-4 text-accent" />{schoolInfo.phone}</p>}
              {schoolInfo?.email && <p className="mt-1 text-sm text-white/70 flex items-center gap-2"><Mail className="h-4 w-4 text-accent" />{schoolInfo.email}</p>}
            </div>
          </div>

          <div className="pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/60">
            <p>© {new Date().getFullYear()} {schoolInfo?.school_name || "MAGIS SCHOOL"}{translatePage(". All rights reserved.")}</p>
            <p>{translatePage("Crafted with excellence.")}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
