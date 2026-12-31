import React, { useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { ThemeProvider, useTheme } from "next-themes";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AdminRoute } from "@/components/AdminRoute";
import { FinanceRoute } from "@/components/FinanceRoute";
import { useSessionTimeout } from "@/hooks/useSessionTimeout";
import { SessionTimeoutWarning } from "@/components/SessionTimeoutWarning";
import { AppearanceLoader } from "@/components/AppearanceLoader";
import { CommandPalette } from "@/components/CommandPalette";
import { ShortcutHelpDialog } from "@/components/ShortcutHelpDialog";
import { ErrorCenterProvider } from "@/components/ErrorCenterProvider";
import { useGlobalOfflineSync } from "@/hooks/useGlobalOfflineSync";
import { useOfflineUXNotifier } from "@/hooks/useOfflineUXNotifier";
import Dashboard from "./pages/Dashboard";
import Learners from "./pages/Students";
import Parents from "./pages/Parents";
import ParentProfile from "./pages/ParentProfile";
import AddLearnerPage from "./pages/AddLearnerPage";
import Alumni from "./pages/Alumni";
import Grades from "./pages/Grades";
import GradeDetail from "./pages/GradeDetail";
import StreamDetail from "./pages/StreamDetail";
import LearningAreasPage from "./pages/LearningAreas";
import Admissions from "./pages/Admissions";
import FeeManagement from "./pages/FeeManagement";
import FinanceDashboard from "./pages/FinanceDashboard";
import BulkLearnerReports from "./pages/BulkLearnerReports";
import Settings from "./pages/Settings";
import Teachers from "./pages/Teachers";
import TeacherProfile from "./pages/TeacherProfile";
import NonTeachingStaff from "./pages/NonTeachingStaff";
import Invoices from "./pages/Invoices";
import FeeStructures from "./pages/FeeStructures";
import Activities from "./pages/Activities";

import LearnerProfilePage from "./pages/LearnerProfilePage";
import LearnerProfile from "./pages/LearnerProfile";
import LearnerSettings from "./pages/LearnerSettings";
import LearnerChangePasswordPage from "./pages/LearnerChangePasswordPage";
import Auth from "./pages/Auth";
import OTPVerification from "./pages/OTPVerification";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import NotFound from "./pages/NotFound";
import Users from "./pages/Users";
import LearnerPortalLayout from "./components/LearnerPortalLayout";
import LearnerDashboard from "./pages/LearnerDashboard";
import LearnerFeeStructures from "./pages/LearnerFeeStructures";
import LearnerFeesPage from "./pages/LearnerFeesPage";
import LearnerCalendar from "./pages/LearnerCalendar";
import Profile from "./pages/Profile";
import AcademicYears from "./pages/AcademicYears";
import Communication from "./pages/Communication";
import OfflineSettings from "./pages/OfflineSettings";
import AcademicSettings from "./pages/AcademicSettings";
import LearnerFeesPortal from "./pages/LearnerFeesPortal";
import Signout from "./pages/Signout";
import Notifications from "./pages/Notifications";

import Blogs from "./pages/Blogs";
import Gallery from "./pages/Gallery";
import Programs from "./pages/Programs";
import Houses from "./pages/Houses";
import Departments from "./pages/Departments";
import Timetable from "./pages/Timetable";
import { TeacherPortalLayout } from "./components/TeacherPortalLayout";
import TeacherDashboard from "./pages/TeacherDashboard";
import TeacherMarks from "./pages/TeacherMarks";
import TeacherPortalProfile from "./pages/TeacherPortalProfile";
import TeacherSettings from "./pages/TeacherSettings";
import TeacherTimetable from "./pages/TeacherTimetable";
import TeacherAddLearners from "./pages/TeacherAddLearners";

import ReleaseMarks from "./pages/ReleaseMarks";
import TeacherMyClass from "./pages/TeacherMyClass";
import LearnerMessages from "./pages/LearnerMessages";
import TeacherMessages from "./pages/TeacherMessages";
import Applications from "./pages/Applications";


const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Avoid blank screens / data flicker when the window regains focus
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      staleTime: 5 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
    },
  },
});

// Component that uses hooks requiring Router and Auth context
function SessionTimeoutWrapper({ children }: { children: React.ReactNode }) {
  const { showWarning, timeRemaining, extendSession } = useSessionTimeout();

  return (
    <>
      {children}
      <SessionTimeoutWarning open={showWarning} timeRemaining={timeRemaining} onExtend={extendSession} />
    </>
  );
}

function GlobalOfflineSyncBootstrap() {
  useGlobalOfflineSync();
  useOfflineUXNotifier();
  return null;
}

// Routes component separated to be inside SessionTimeoutWrapper
function AppRoutes() {
  return (
    <Routes>
      {/* Authentication */}
      <Route path="/" element={<Auth />} />
      <Route path="/auth" element={<Auth />} />
      <Route path="/otp-verification" element={<OTPVerification />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/signout" element={<Signout />} />

      {/* Learner Portal Routes */}
      <Route
        path="/learner-portal"
        element={
          <ProtectedRoute>
            <LearnerPortalLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<LearnerDashboard />} />
        <Route path="profile" element={<LearnerProfilePage />} />
        <Route path="fees" element={<LearnerFeesPage />} />
        <Route path="fee-structures" element={<LearnerFeeStructures />} />
        
        <Route path="calendar" element={<LearnerCalendar />} />
        <Route path="timetable" element={<Navigate to="/learner-portal/calendar" replace />} />
        <Route path="messages" element={<LearnerMessages />} />
        <Route path="settings" element={<LearnerSettings />} />
        <Route path="settings/change-password" element={<LearnerChangePasswordPage />} />
      </Route>

      {/* Teacher Portal Routes */}
      <Route
        path="/teacher-portal"
        element={
          <ProtectedRoute>
            <TeacherPortalLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<TeacherDashboard />} />
        <Route path="my-class" element={<TeacherMyClass />} />
        <Route path="marks" element={<TeacherMarks />} />
        <Route path="add-learners" element={<TeacherAddLearners />} />
        <Route path="messages" element={<TeacherMessages />} />
        <Route path="timetable" element={<TeacherTimetable />} />
        <Route path="profile" element={<TeacherPortalProfile />} />
        <Route path="settings" element={<TeacherSettings />} />
      </Route>

      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Dashboard />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/finance-dashboard"
        element={
          <ProtectedRoute>
            <FinanceRoute>
              <FinanceDashboard />
            </FinanceRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/learners"
        element={
          <ProtectedRoute>
            <Learners />
          </ProtectedRoute>
        }
      />
      <Route
        path="/learners/add"
        element={
          <ProtectedRoute>
            <AddLearnerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/learners/:id"
        element={
          <ProtectedRoute>
            <LearnerProfile />
          </ProtectedRoute>
        }
      />

      <Route
        path="/parents"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Parents />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/parents/:parentId"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <ParentProfile />
            </AdminRoute>
          </ProtectedRoute>
        }
      />

      <Route
        path="/alumni"
        element={
          <ProtectedRoute>
            <Alumni />
          </ProtectedRoute>
        }
      />
      <Route
        path="/grades"
        element={
          <ProtectedRoute>
            <Grades />
          </ProtectedRoute>
        }
      />
      <Route
        path="/grades/:grade"
        element={
          <ProtectedRoute>
            <GradeDetail />
          </ProtectedRoute>
        }
      />
      <Route
        path="/grades/:grade/:stream"
        element={
          <ProtectedRoute>
            <StreamDetail />
          </ProtectedRoute>
        }
      />
      <Route
        path="/release-marks"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <ReleaseMarks />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/learning-areas"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <LearningAreasPage />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/teachers"
        element={
          <ProtectedRoute>
            <Teachers />
          </ProtectedRoute>
        }
      />
      <Route
        path="/teachers/:id"
        element={
          <ProtectedRoute>
            <TeacherProfile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/non-teaching-staff"
        element={
          <ProtectedRoute>
            <NonTeachingStaff />
          </ProtectedRoute>
        }
      />
      <Route
        path="/activities"
        element={
          <ProtectedRoute>
            <Activities />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admissions"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Admissions />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/fees"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <FeeManagement />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/invoices"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Invoices />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/fee-structures"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <FeeStructures />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/bulk-learner-reports"
        element={
          <ProtectedRoute>
            <BulkLearnerReports />
          </ProtectedRoute>
        }
      />
      <Route
        path="/profile"
        element={
          <ProtectedRoute>
            <Profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <Settings />
          </ProtectedRoute>
        }
      />
      <Route path="/users" element={<Users />} />
      <Route
        path="/academic-years"
        element={
          <ProtectedRoute>
            <AcademicYears />
          </ProtectedRoute>
        }
      />
      <Route
        path="/communication"
        element={
          <ProtectedRoute>
            <Communication />
          </ProtectedRoute>
        }
      />
      <Route
        path="/offline-storage"
        element={
          <ProtectedRoute>
            <OfflineSettings />
          </ProtectedRoute>
        }
      />
      <Route
        path="/academic-settings"
        element={
          <ProtectedRoute>
            <AcademicSettings />
          </ProtectedRoute>
        }
      />
      <Route
        path="/learner-fees"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <LearnerFeesPortal />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <Notifications />
          </ProtectedRoute>
        }
      />
      <Route
        path="/blogs"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Blogs />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/programs"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Programs />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/gallery"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Gallery />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/houses"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Houses />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/departments"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Departments />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/timetable"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Timetable />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route
        path="/applications"
        element={
          <ProtectedRoute>
            <AdminRoute>
              <Applications />
            </AdminRoute>
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <LanguageProvider>
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
        <ThemeChromeSync />
        <TooltipProvider>
          <BrowserRouter>
            <AuthProvider>
              <GlobalOfflineSyncBootstrap />
              <AppearanceLoader />
              <ErrorCenterProvider />
              <Toaster />
              <Sonner />
              <CommandPalette />
              <ShortcutHelpDialog />
              <SessionTimeoutWrapper>
                <AppRoutes />
              </SessionTimeoutWrapper>
            </AuthProvider>
          </BrowserRouter>
        </TooltipProvider>
      </ThemeProvider>
    </LanguageProvider>
  </QueryClientProvider>
);

function ThemeChromeSync() {
  const { resolvedTheme } = useTheme();

  useEffect(() => {
    const isDark = resolvedTheme === "dark";
    const themeColor = isDark ? "#1e2933" : "#ffffff";
    const themeMeta = document.querySelector('meta[name="theme-color"]:not([media])');

    if (themeMeta) {
      themeMeta.setAttribute("content", themeColor);
    }

    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
  }, [resolvedTheme]);

  return null;
}

export default App;
