import React from 'react';
import { CoriapayProvider, useCoriapay } from './context/CoriapayContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastContainer } from './components/common/ToastContainer';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewTransferPage } from './pages/NewTransferPage';
import { ConfirmTransferPage } from './pages/ConfirmTransferPage';
import { PaymentPage } from './pages/PaymentPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { ProfilePage } from './pages/ProfilePage';
import { SupportPage } from './pages/SupportPage';
import { SettingsPage } from './pages/SettingsPage';
import { AdminPage } from './pages/AdminPage';
import { OwnerAuthPage } from './pages/OwnerAuthPage';
import { EmailVerificationPage } from './pages/EmailVerificationPage';
import { CoriaClientWidget } from './components/coria/CoriaClientWidget';

function AppRouter() {
  const { route, authReady, ownerGateOpen, ownerSessionToken } = useCoriapay();

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F9F7] dark:bg-[#0B1611]">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/assets/aistudio/l_icone_fec4bb32.jpeg"
            alt="CORIAPAY"
            referrerPolicy="no-referrer"
            className="w-14 h-14 rounded-2xl bg-white shadow-sm object-contain"
          />
          <div className="font-display font-bold text-sm text-[#123D2B] dark:text-white">
            Chargement de CORIAPAY...
          </div>
        </div>
      </div>
    );
  }

  // Discreet private owner gate (never exposed in public navigation or URL hash)
  if (ownerGateOpen) {
    return ownerSessionToken ? <AdminPage /> : <OwnerAuthPage />;
  }

  const renderPage = () => {
    switch (route) {
      case 'home':
        return <HomePage />;
      case 'login':
        return <LoginPage />;
      case 'register':
        return <RegisterPage />;
      case 'forgot-password':
        return <ForgotPasswordPage />;
      case 'verify-email':
        return <EmailVerificationPage />;
      case 'dashboard':
        return <DashboardPage />;
      case 'new-transfer':
        return <NewTransferPage />;
      case 'confirm-transfer':
        return <ConfirmTransferPage />;
      case 'payment':
        return <PaymentPage />;
      case 'transactions':
        return <TransactionsPage mode="all" />;
      case 'history':
        return <TransactionsPage mode="history" />;
      case 'notifications':
        return <NotificationsPage />;
      case 'profile':
        return <ProfilePage initialTab="info" />;
      case 'kyc':
        return <ProfilePage initialTab="kyc" />;
      case 'support':
        return <SupportPage />;
      case 'settings':
        return <SettingsPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <>
      {renderPage()}
      <CoriaClientWidget />
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CoriapayProvider>
        <AppRouter />
        <ToastContainer />
      </CoriapayProvider>
    </ErrorBoundary>
  );
}
