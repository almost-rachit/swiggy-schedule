import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext.jsx';
import { MealPlannerProvider } from './context/MealPlannerContext.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import AppShell from './components/shell/AppShell.jsx';
import ToastBanner from './components/ToastBanner.jsx';
import LoginPage from './pages/LoginPage.jsx';
import RegisterPage from './pages/RegisterPage.jsx';
import ForgotPasswordPage from './pages/ForgotPasswordPage.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import CreateSchedulePage from './pages/CreateSchedulePage.jsx';
import FixedFoodPage from './pages/FixedFoodPage.jsx';
import AiConfigPage from './pages/AiConfigPage.jsx';
import OrderConfirmationPage from './pages/OrderConfirmationPage.jsx';
import OrderHistoryPage from './pages/OrderHistoryPage.jsx';

function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <AppShell>{children}</AppShell>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MealPlannerProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ForgotPasswordPage />} />

            {/* Protected App Routes */}
            <Route
              path="/"
              element={
                <ProtectedPage>
                  <DashboardPage />
                </ProtectedPage>
              }
            />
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
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <ToastBanner />
        </BrowserRouter>
      </MealPlannerProvider>
    </AuthProvider>
  );
}
