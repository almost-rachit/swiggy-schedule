import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { MealPlannerProvider } from './context/MealPlannerContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AppShell from './components/shell/AppShell.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import SwUpdateBanner from './components/SwUpdateBanner.jsx';
import ToastBanner from './components/ToastBanner.jsx';
import { hasSeenWelcome } from './utils/welcome.js';

const WelcomePage = lazy(() => import('./pages/WelcomePage.jsx'));
const LoginPage = lazy(() => import('./pages/LoginPage.jsx'));
const RegisterPage = lazy(() => import('./pages/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage.jsx'));
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'));
const CreateSchedulePage = lazy(() => import('./pages/CreateSchedulePage.jsx'));
const FixedFoodPage = lazy(() => import('./pages/FixedFoodPage.jsx'));
const AiConfigPage = lazy(() => import('./pages/AiConfigPage.jsx'));
const OrderConfirmationPage = lazy(() => import('./pages/OrderConfirmationPage.jsx'));
const OrderHistoryPage = lazy(() => import('./pages/OrderHistoryPage.jsx'));
const NotificationPreferencesPage = lazy(() =>
  import('./pages/NotificationPreferencesPage.jsx')
);
const CalendarPage = lazy(() => import('./pages/CalendarPage.jsx'));
const SchedulesPage = lazy(() => import('./pages/SchedulesPage.jsx'));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx'));
const BudgetPage = lazy(() => import('./pages/BudgetPage.jsx'));
const GroupMealsPage = lazy(() => import('./pages/GroupMealsPage.jsx'));
const ExamWeekModePage = lazy(() => import('./pages/ExamWeekModePage.jsx'));
const CampusDiscoverPage = lazy(() => import('./pages/CampusDiscoverPage.jsx'));
const CampusRewardsPage = lazy(() => import('./pages/CampusRewardsPage.jsx'));
const PartnerDashboardPage = lazy(() => import('./pages/PartnerDashboardPage.jsx'));
const SwiggyImpactPage = lazy(() => import('./pages/SwiggyImpactPage.jsx'));

function RouteFallback() {
  return (
    <div
      role="status"
      aria-label="Loading page"
      className="w-full min-w-0 space-y-5 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7"
    >
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-xl bg-savor-mutedBg savor-shimmer" />
        <div className="h-4 w-64 rounded-full bg-savor-mutedBg savor-shimmer" />
      </div>
      <div className="grid gap-4 rounded-3xl border border-savor-border bg-savor-surface p-5 min-[761px]:grid-cols-[220px_1fr]">
        <div className="h-44 rounded-2xl bg-savor-mutedBg savor-shimmer" />
        <div className="space-y-3 py-1">
          <div className="h-4 w-28 rounded-full bg-savor-mutedBg savor-shimmer" />
          <div className="h-6 w-52 rounded-xl bg-savor-mutedBg savor-shimmer" />
          <div className="h-4 w-40 rounded-full bg-savor-mutedBg savor-shimmer" />
          <div className="h-10 w-44 rounded-xl bg-savor-mutedBg savor-shimmer" />
        </div>
      </div>
    </div>
  );
}

function PublicFallback() {
  return (
    <div
      role="status"
      aria-label="Loading"
      className="flex min-h-screen items-center justify-center bg-savor-bg px-4"
    >
      <div className="h-80 w-full max-w-md rounded-2xl border border-savor-border bg-savor-surface savor-shimmer" />
    </div>
  );
}

function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <AppShell>
        <ErrorBoundary>
          <Suspense fallback={<RouteFallback />}>{children}</Suspense>
        </ErrorBoundary>
      </AppShell>
    </ProtectedRoute>
  );
}

function HomeRoute() {
  const [welcomed, setWelcomed] = React.useState(() => hasSeenWelcome());
  if (!welcomed) {
    return (
      <Suspense fallback={<PublicFallback />}>
        <WelcomePage onComplete={() => setWelcomed(true)} />
      </Suspense>
    );
  }
  return (
    <ProtectedPage>
      <DashboardPage />
    </ProtectedPage>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <MealPlannerProvider>
          <BrowserRouter>
          <ErrorBoundary>
          <Routes>
            {/* Public Welcome & Auth Routes */}
            <Route
              path="/welcome"
              element={
                <Suspense fallback={<PublicFallback />}>
                  <WelcomePage />
                </Suspense>
              }
            />
            <Route
              path="/login"
              element={
                <Suspense fallback={<PublicFallback />}>
                  <LoginPage />
                </Suspense>
              }
            />
            <Route
              path="/register"
              element={
                <Suspense fallback={<PublicFallback />}>
                  <RegisterPage />
                </Suspense>
              }
            />
            <Route
              path="/forgot-password"
              element={
                <Suspense fallback={<PublicFallback />}>
                  <ForgotPasswordPage />
                </Suspense>
              }
            />
            <Route
              path="/reset-password"
              element={
                <Suspense fallback={<PublicFallback />}>
                  <ForgotPasswordPage />
                </Suspense>
              }
            />

            {/* Home Route (First-visit Welcome gate, then Home Dashboard) */}
            <Route path="/" element={<HomeRoute />} />
            <Route
              path="/create-schedule"
              element={
                <ProtectedPage>
                  <CreateSchedulePage />
                </ProtectedPage>
              }
            />
            <Route
              path="/fixed-food"
              element={
                <ProtectedPage>
                  <FixedFoodPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/ai-config"
              element={
                <ProtectedPage>
                  <AiConfigPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/confirmations"
              element={
                <ProtectedPage>
                  <OrderConfirmationPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/history"
              element={
                <ProtectedPage>
                  <OrderHistoryPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/notifications/preferences"
              element={
                <ProtectedPage>
                  <NotificationPreferencesPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/schedules"
              element={
                <ProtectedPage>
                  <SchedulesPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/calendar"
              element={
                <ProtectedPage>
                  <CalendarPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/impact"
              element={
                <ProtectedPage>
                  <SwiggyImpactPage />
                </ProtectedPage>
              }
            />
            <Route path="/under-the-hood" element={<Navigate to="/impact" replace />} />
            <Route
              path="/profile"
              element={
                <ProtectedPage>
                  <ProfilePage />
                </ProtectedPage>
              }
            />
            <Route
              path="/budget"
              element={
                <ProtectedPage>
                  <BudgetPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/groups"
              element={
                <ProtectedPage>
                  <GroupMealsPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/exam-mode"
              element={
                <ProtectedPage>
                  <ExamWeekModePage />
                </ProtectedPage>
              }
            />
            <Route
              path="/discover"
              element={
                <ProtectedPage>
                  <CampusDiscoverPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/rewards"
              element={
                <ProtectedPage>
                  <CampusRewardsPage />
                </ProtectedPage>
              }
            />
            <Route
              path="/partner"
              element={
                <ProtectedPage>
                  <PartnerDashboardPage />
                </ProtectedPage>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </ErrorBoundary>
          <SwUpdateBanner />
          <ToastBanner />
          </BrowserRouter>
        </MealPlannerProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
