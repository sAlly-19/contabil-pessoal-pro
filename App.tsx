import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AccountingProvider } from './context/AccountingContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { Layout } from './components/Layout';
import { ChartOfAccounts } from './pages/ChartOfAccounts';
import { JournalEntries } from './pages/JournalEntries';
import { TrialBalance } from './pages/TrialBalance';
import { GeneralLedger } from './pages/GeneralLedger';
import { Settings } from './pages/Settings';
import { Dashboard } from './pages/Dashboard';
import { Tools } from './pages/Tools';
import { Budgeting } from './pages/Budgeting';
import { IncomeStatement } from './pages/IncomeStatement';

const App: React.FC = () => {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AccountingProvider>
          <HashRouter>
            <Routes>
              <Route path="/" element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="balancete" element={<TrialBalance />} />
                <Route path="resultado" element={<IncomeStatement />} />
                <Route path="plano-contas" element={<ChartOfAccounts />} />
                <Route path="lancamentos" element={<JournalEntries />} />
                <Route path="razao" element={<GeneralLedger />} />
                <Route path="ferramentas" element={<Tools />} />
                <Route path="orcamento" element={<Budgeting />} />
                <Route path="configuracoes" element={<Settings />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
          </HashRouter>
        </AccountingProvider>
      </ToastProvider>
    </ThemeProvider>
  );
};

export default App;