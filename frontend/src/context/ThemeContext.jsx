import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

const THEME_STORAGE_KEY = 'savor_theme';
const TEXT_SIZE_STORAGE_KEY = 'savor_text_size';
const VALID_TEXT_SIZES = ['normal', 'large', 'xl'];

const ThemeContext = createContext({
  theme: 'light',
  setTheme: () => {},
  toggleTheme: () => 'light',
  textSize: 'normal',
  setTextSize: () => {},
});

function readInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
}

function readInitialTextSize() {
  if (typeof window === 'undefined') return 'normal';
  try {
    const saved = window.localStorage.getItem(TEXT_SIZE_STORAGE_KEY);
    if (VALID_TEXT_SIZES.includes(saved)) return saved;
  } catch {
    // Ignore storage access errors
  }
  return 'normal';
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(readInitialTheme);
  const [textSize, setTextSizeState] = useState(readInitialTextSize);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.setAttribute('data-theme', 'dark');
    } else {
      root.removeAttribute('data-theme');
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage access errors
    }
  }, [theme]);

  useEffect(() => {
    const root = document.documentElement;
    if (textSize === 'normal') {
      root.removeAttribute('data-text-size');
    } else {
      root.setAttribute('data-text-size', textSize);
    }
    try {
      window.localStorage.setItem(TEXT_SIZE_STORAGE_KEY, textSize);
    } catch {
      // Ignore storage access errors
    }
  }, [textSize]);

  const setTheme = useCallback((next) => {
    setThemeState(next === 'dark' ? 'dark' : 'light');
  }, []);

  const setTextSize = useCallback((next) => {
    setTextSizeState(VALID_TEXT_SIZES.includes(next) ? next : 'normal');
  }, []);

  const toggleTheme = useCallback(() => {
    let resolved = 'light';
    setThemeState((prev) => {
      resolved = prev === 'dark' ? 'light' : 'dark';
      return resolved;
    });
    return resolved;
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, textSize, setTextSize }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
