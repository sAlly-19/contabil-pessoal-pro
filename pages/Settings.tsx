import React from 'react';
import { useTheme, Theme } from '../context/ThemeContext';
import { Moon, Sun, RefreshCw, Droplets, Zap, EyeOff, Check, Palette } from 'lucide-react';
import { useToast } from '../context/ToastContext';

export const Settings: React.FC = () => {
  const { theme, setTheme } = useTheme();
  const toast = useToast();

  const handleRefresh = () => {
    toast("Recarregando sistema...", "info");
    setTimeout(() => {
        window.location.href = window.location.href; // Safer SPA reload
    }, 1000);
  };

  const themes: Array<{id: Theme, name: string, description: string, icon: React.ReactNode, previewClass: string}> = [
      { 
          id: 'light', 
          name: 'Padrão Claro', 
          description: 'Interface limpa com tons de cinza e azul.',
          icon: <Sun size={24} />,
          previewClass: 'bg-slate-100 border-slate-200 text-slate-800'
      },
      { 
          id: 'dark', 
          name: 'Padrão Escuro', 
          description: 'Conforto visual para ambientes com pouca luz.',
          icon: <Moon size={24} />,
          previewClass: 'bg-slate-900 border-slate-700 text-slate-100'
      },
      { 
          id: 'glass-light', 
          name: 'Glass Light', 
          description: 'Transparência e desfoque com fundo gradiente suave.',
          icon: <Droplets size={24} />,
          previewClass: 'bg-gradient-to-br from-blue-100 to-indigo-100 border-white/50 text-slate-800'
      },
      { 
          id: 'glass-dark', 
          name: 'Glass Dark', 
          description: 'Elegância moderna com fundo profundo e painéis de vidro.',
          icon: <Droplets size={24} className="text-indigo-400"/>,
          previewClass: 'bg-gradient-to-br from-slate-900 to-indigo-950 border-white/10 text-slate-200'
      },
      { 
          id: 'blackout', 
          name: 'Blackout', 
          description: 'Preto absoluto. Ideal para telas OLED. Alto contraste.',
          icon: <EyeOff size={24} />,
          previewClass: 'bg-black border-neutral-800 text-neutral-300'
      },
      { 
          id: 'minimalist', 
          name: 'Minimalista', 
          description: 'Sem sombras, sem curvas. Foco total na informação.',
          icon: <Zap size={24} />,
          previewClass: 'bg-white border-black text-black ring-1 ring-black'
      },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in duration-500">
      
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-800 dark:text-white">Configurações</h1>
        <p className="text-slate-500 dark:text-slate-400">Personalize a aparência e comportamento do sistema.</p>
      </div>

      {/* Appearance Section */}
      <section>
        <div className="flex items-center gap-2 mb-4">
            <Palette size={20} className="text-app-blue"/>
            <h2 className="text-lg font-semibold text-slate-800 dark:text-white">Temas e Aparência</h2>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {themes.map((t) => {
                const isActive = theme === t.id;
                return (
                    <button
                        key={t.id}
                        onClick={() => setTheme(t.id)}
                        className={`
                            relative flex flex-col text-left p-4 rounded-xl border-2 transition-all duration-200 group
                            ${isActive 
                                ? 'border-app-blue ring-2 ring-app-blue/20 shadow-lg scale-[1.02]' 
                                : 'border-slate-200 dark:border-slate-700 hover:border-app-blue/50 hover:shadow-md bg-white dark:bg-slate-800'}
                        `}
                    >
                        {/* Preview Header */}
                        <div className={`h-24 w-full rounded-lg mb-4 flex items-center justify-center border ${t.previewClass} overflow-hidden`}>
                            {t.icon}
                            {/* Fake UI elements for preview */}
                            <div className="absolute top-2 right-2 w-12 h-2 rounded bg-current opacity-20"></div>
                            <div className="absolute bottom-2 left-2 w-20 h-2 rounded bg-current opacity-20"></div>
                        </div>

                        <div className="flex justify-between items-start w-full">
                            <div>
                                <h3 className={`font-bold ${isActive ? 'text-app-blue' : 'text-slate-700 dark:text-slate-200'}`}>
                                    {t.name}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                                    {t.description}
                                </p>
                            </div>
                            {isActive && (
                                <div className="bg-app-blue text-white p-1 rounded-full shadow-sm">
                                    <Check size={14} />
                                </div>
                            )}
                        </div>
                    </button>
                );
            })}
        </div>
      </section>

      <hr className="border-slate-200 dark:border-slate-700" />

      {/* System Section */}
      <section>
        <div className="flex items-center gap-2 mb-4">
            <RefreshCw size={20} className="text-slate-500 dark:text-slate-400"/>
            <h2 className="text-lg font-semibold text-slate-800 dark:text-white">Manutenção do Sistema</h2>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-lg shadow-sm border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="p-6 flex items-center justify-between">
                <div>
                <h3 className="text-sm font-medium text-slate-800 dark:text-slate-200">Recarregar Aplicação</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Utilize caso encontre problemas de conexão, bugs visuais ou travamentos.
                </p>
                </div>
                <button
                onClick={handleRefresh}
                className="flex items-center px-4 py-2 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors border border-slate-200 dark:border-slate-600"
                >
                <RefreshCw size={16} className="mr-2" />
                Recarregar
                </button>
            </div>
        </div>
      </section>

      <div className="text-center text-xs text-slate-400 pt-8">
        Contábil Pessoal Pro &copy; {new Date().getFullYear()} - Versão 5.1
      </div>
    </div>
  );
};