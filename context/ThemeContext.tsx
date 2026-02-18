import React, { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark' | 'glass-light' | 'glass-dark' | 'blackout' | 'minimalist';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void; // Keeps simple toggle between light/dark for header buttons if needed
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [theme, setThemeState] = useState<Theme>(() => {
    // Check local storage or system preference
    const saved = localStorage.getItem('app-theme') as Theme;
    if (saved) return saved;
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    
    // Remove all possible theme classes
    root.classList.remove('light', 'dark', 'theme-glass-light', 'theme-glass-dark', 'theme-blackout', 'theme-minimalist');
    
    // Logic to determine if we need the 'dark' utility class from Tailwind
    // 'dark', 'glass-dark', and 'blackout' use dark mode utilities
    const isDarkBase = theme === 'dark' || theme === 'glass-dark' || theme === 'blackout';

    if (isDarkBase) {
        root.classList.add('dark');
    } else {
        root.classList.add('light');
    }

    // Add the specific theme class for CSS overrides (defined in index.html)
    if (theme !== 'light' && theme !== 'dark') {
        root.classList.add(`theme-${theme}`);
    }

    localStorage.setItem('app-theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    // Simple toggle behavior for legacy buttons: rotates between standard light and dark
    setThemeState(prev => (prev === 'light' ? 'dark' : 'light'));
  };

  const setTheme = (t: Theme) => {
    setThemeState(t);
  }

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};