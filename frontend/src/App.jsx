import React from 'react';
import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { BranchProvider } from './contexts/BranchContext';
import { CartProvider } from './contexts/CartContext';
import { CompetitionProvider } from './features/competition/context/CompetitionContext';
import AppRoutes from './routes/AppRoutes';
import ErrorBoundary from './components/ErrorBoundary';
import ToastHost from './components/ToastHost';
import ConfirmHost from './components/ConfirmHost';

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BranchProvider>
          <CartProvider>
            <CompetitionProvider>
              <ErrorBoundary>
                <AppRoutes />
                <ToastHost />
                <ConfirmHost />
              </ErrorBoundary>
            </CompetitionProvider>
          </CartProvider>
        </BranchProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
