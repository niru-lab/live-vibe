import { createContext, useContext, useEffect } from "react";

// Feyrn is dark only (decision 01.01.2027). The provider stays so existing imports keep working,
// but there is no light mode any more and setTheme does nothing.
type Theme = "dark";

type ThemeProviderProps = {
  children: React.ReactNode;
  /** Ignored – kept for compatibility. */
  defaultTheme?: string;
  /** Ignored – kept for compatibility. */
  storageKey?: string;
};

type ThemeProviderState = {
  theme: Theme;
  setTheme: (theme: string) => void;
};

const initialState: ThemeProviderState = { theme: "dark", setTheme: () => undefined };

const ThemeProviderContext = createContext<ThemeProviderState>(initialState);

export function ThemeProvider({ children }: ThemeProviderProps) {
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove("light");
    root.classList.add("dark");
    root.setAttribute("data-theme", "dark");
  }, []);

  return <ThemeProviderContext.Provider value={initialState}>{children}</ThemeProviderContext.Provider>;
}

export const useTheme = () => useContext(ThemeProviderContext);
