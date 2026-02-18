import React, { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, BookOpen, FileText, Settings, PlusCircle, Menu, X, PieChart, Briefcase, Wrench, TrendingUp } from 'lucide-react';
import { GlassBackground } from './GlassBackground';

const SidebarItem: React.FC<{ to: string; icon: React.ReactNode; label: string; onClick?: () => void }> = ({ to, icon, label, onClick }) => {
  return (
    <NavLink
      to={to}
      onClick={onClick}
      className={({ isActive }) =>
        `flex items-center px-4 py-3 text-sm font-medium transition-colors rounded-r-full mr-2 mb-1 ${
          isActive
            ? 'bg-app-blue/10 text-app-blue border-l-4 border-app-blue dark:text-blue-400 dark:bg-blue-900/20'
            : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800 border-l-4 border-transparent'
        }`
      }
    >
      <span className="mr-3">{icon}</span>
      {label}
    </NavLink>
  );
};

export const Layout: React.FC = () => {
  const location = useLocation();
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const getTitle = () => {
    switch (location.pathname) {
      case '/': return 'Dashboard';
      case '/balancete': return 'Balancete de Verificação';
      case '/resultado': return 'Demonstrativo de Resultado';
      case '/plano-contas': return 'Plano de Contas';
      case '/lancamentos': return 'Lançamentos Contábeis';
      case '/razao': return 'Razão Analítico';
      case '/orcamento': return 'Orçamento';
      case '/ferramentas': return 'Ferramentas Avançadas';
      case '/configuracoes': return 'Configurações';
      default: return 'Contábil Pessoal';
    }
  };

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);
  const closeSidebar = () => setIsSidebarOpen(false);

  return (
    <div className="flex h-screen font-sans overflow-hidden transition-colors duration-200 relative">
      
      {/* Animated Background for Glass Themes */}
      <GlassBackground />

      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 z-20 bg-black/50 lg:hidden backdrop-blur-sm transition-opacity"
          onClick={closeSidebar}
        />
      )}

      {/* Sidebar */}
      <aside 
        className={`fixed lg:static inset-y-0 left-0 z-30 w-64 bg-white dark:bg-slate-950 flex flex-col border-r border-slate-200 dark:border-slate-800 transform transition-transform duration-300 ease-in-out lg:transform-none shadow-xl lg:shadow-none ${
          isSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-6 bg-white dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center">
            <div className="w-8 h-8 bg-app-blue rounded flex items-center justify-center mr-3 font-bold text-white font-mono shadow-lg shadow-blue-500/30">
              CP
            </div>
            <span className="text-slate-800 dark:text-white font-semibold text-lg tracking-tight">Contábil Pro</span>
          </div>
          <button onClick={closeSidebar} className="lg:hidden text-slate-500 hover:text-slate-700 dark:text-slate-400">
            <X size={24} />
          </button>
        </div>

        <nav className="flex-1 py-6 overflow-y-auto custom-scrollbar">
          <SidebarItem to="/" icon={<PieChart size={18} />} label="Dashboard" onClick={closeSidebar} />

          <div className="px-6 mt-4 mb-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Cadastros
          </div>
          <SidebarItem to="/plano-contas" icon={<BookOpen size={18} />} label="Plano de Contas" onClick={closeSidebar} />
          <SidebarItem to="/orcamento" icon={<Briefcase size={18} />} label="Orçamento" onClick={closeSidebar} />
          
          <div className="px-6 mt-6 mb-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Movimentação
          </div>
          <SidebarItem to="/lancamentos" icon={<PlusCircle size={18} />} label="Lançamentos" onClick={closeSidebar} />
          <SidebarItem to="/ferramentas" icon={<Wrench size={18} />} label="Ferramentas" onClick={closeSidebar} />

          <div className="px-6 mt-6 mb-2 text-xs font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            Relatórios
          </div>
          <SidebarItem to="/resultado" icon={<TrendingUp size={18} />} label="Demonstrativo Result." onClick={closeSidebar} />
          <SidebarItem to="/balancete" icon={<LayoutDashboard size={18} />} label="Balancete" onClick={closeSidebar} />
          <SidebarItem to="/razao" icon={<FileText size={18} />} label="Razão Analítico" onClick={closeSidebar} />
        </nav>

        <div className="border-t border-slate-200 dark:border-slate-800 p-2">
           <SidebarItem to="/configuracoes" icon={<Settings size={18} />} label="Configurações" onClick={closeSidebar} />
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 relative z-10">
        {/* Header */}
        <header className="h-16 bg-white dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between px-4 lg:px-8 shadow-sm z-10 transition-colors duration-200">
          <div className="flex items-center gap-3">
            <button 
              onClick={toggleSidebar} 
              className="lg:hidden p-2 -ml-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-700 rounded-md"
            >
              <Menu size={24} />
            </button>
            <h1 className="text-slate-800 dark:text-white text-lg lg:text-xl font-semibold truncate">{getTitle()}</h1>
          </div>
          <div className="flex items-center space-x-4">
             <div className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 text-sm font-medium border border-slate-300 dark:border-slate-600">
                R$
             </div>
          </div>
        </header>

        {/* Content Body */}
        <div className="flex-1 overflow-auto p-4 lg:p-8 custom-scrollbar">
          <div className="max-w-7xl mx-auto h-full flex flex-col">
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
};