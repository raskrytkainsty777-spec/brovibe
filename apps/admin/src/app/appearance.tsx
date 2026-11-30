import { Moon, Sun } from "lucide-react";
import { useLayoutEffect, useState } from "react";

import { Button } from "@/components/ui/button";

const themeKey = "brovibe-theme";
type Theme = "dark" | "light";

const readTheme = (): Theme => {
  try {
    return window.localStorage.getItem(themeKey) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
};

export interface Appearance {
  theme: Theme;
  toggle: () => void;
}

export const useAppearance = (): Appearance => {
  const [theme, setTheme] = useState(readTheme);
  useLayoutEffect(() => {
    const { dataset } = document.documentElement;
    // Suppress transitions while the browser applies the new theme.
    dataset.themeSwitching = "";
    dataset.theme = theme;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        delete dataset.themeSwitching;
      });
    });
    return () => {
      cancelAnimationFrame(frame);
      delete dataset.themeSwitching;
    };
  }, [theme]);
  const toggle = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    try {
      window.localStorage.setItem(themeKey, next);
    } catch {
      // Browser storage may be unavailable in restricted contexts.
    }
  };
  return { theme, toggle };
};

export const Brand = () => (
  <div className="brand">
    <img alt="" className="brand-icon" src="/admin/assets/brovibe.svg" />
    <div>
      <span className="brand-name">BroVibe</span>
      <small>Панель оператора</small>
    </div>
  </div>
);

export const ThemeToggle = ({
  theme,
  toggle,
}: {
  theme: Theme;
  toggle: () => void;
}) => {
  const label =
    theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему";
  const Icon = theme === "dark" ? Sun : Moon;
  return (
    <Button
      variant="outline"
      size="icon"
      className="theme-toggle"
      aria-label={label}
      title={label}
      onClick={toggle}
    >
      <Icon aria-hidden="true" />
    </Button>
  );
};
