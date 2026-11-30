export type Theme = "dark" | "light";

export const initialTheme = (): Theme => {
  const system = window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
  try {
    const saved = window.localStorage.getItem("bv-theme");
    return saved === "dark" || saved === "light" ? saved : system;
  } catch {
    return system;
  }
};

export const saveTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
  try {
    window.localStorage.setItem("bv-theme", theme);
  } catch {
    // The theme still applies when browser storage is unavailable.
  }
};
