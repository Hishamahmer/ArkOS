import themesJson from "./themesData.json";

export interface ThemePalette {
  id: string;
  label: string;
  appearance: "light" | "dark";
  colors: Record<string, string>;
  variants?: {
    dark?: Record<string, string>;
    light?: Record<string, string>;
  };
}

const DEFAULT_WHITE_THEME: ThemePalette = {
  id: "default-white",
  label: "Studio White (Default)",
  appearance: "light",
  colors: {
    canvas: "#ffffff",
    chrome: "#ffffff",
    toolbar: "#ffffff",
    toolbarForeground: "#111113",
    toolbarBorder: "#ececef",
    surface: "#ffffff",
    surfaceRaised: "#f5f5f7",
    surfaceOverlay: "#ffffff",
    text: "#111113",
    textMuted: "#6e6e73",
    border: "#e6e6ea",
    input: "#dcdce2",
    focus: "#111113",
    accent: "#111113",
    accentForeground: "#ffffff",
    accentSurface: "#f2f2f5",
    secondary: "#f3f3f5",
    secondaryForeground: "#18181b",
    muted: "#f4f4f6",
    mutedForeground: "#6e6e73",
    sidebar: "#f8f8f9",
    sidebarForeground: "#18181b",
    sidebarMutedForeground: "#6e6e73",
    sidebarRowHover: "#efefef",
    sidebarRowActive: "#e9e9ed",
    sidebarBorder: "#ececef",
    messageSurface: "#f4f4f6",
    messageForeground: "#111113",
    codeBackground: "#f6f6f8",
    codeForeground: "#18181b",
    terminalBackground: "#141417",
    terminalForeground: "#f4f4f5",
    success: "#16a34a",
    warning: "#d97706",
    error: "#dc2626",
  },
  variants: {
    dark: {
      canvas: "#111113",
      chrome: "#111113",
      toolbar: "#111113",
      toolbarForeground: "#f5f5f7",
      toolbarBorder: "#242429",
      surface: "#18181c",
      surfaceRaised: "#202026",
      surfaceOverlay: "#1a1a1f",
      text: "#f5f5f7",
      textMuted: "#9898a2",
      border: "#27272d",
      input: "#2c2c34",
      focus: "#ffffff",
      accent: "#ffffff",
      accentForeground: "#111113",
      accentSurface: "#26262d",
      secondary: "#232329",
      secondaryForeground: "#f5f5f7",
      muted: "#202026",
      mutedForeground: "#9898a2",
      sidebar: "#151518",
      sidebarForeground: "#f5f5f7",
      sidebarMutedForeground: "#8e8e98",
      sidebarRowHover: "#222228",
      sidebarRowActive: "#2a2a32",
      sidebarBorder: "#242429",
      messageSurface: "#222228",
      messageForeground: "#f5f5f7",
      codeBackground: "#141418",
      codeForeground: "#e4e4e7",
      terminalBackground: "#0d0d10",
      terminalForeground: "#f4f4f5",
      success: "#22c55e",
      warning: "#f59e0b",
      error: "#ef4444",
    },
  },
};

export const BUILTIN_THEMES: Record<string, ThemePalette> = {
  "default-white": DEFAULT_WHITE_THEME,
  ...(themesJson as unknown as Record<string, ThemePalette>),
};

export const BUILTIN_THEME_LIST: ThemePalette[] = Object.values(BUILTIN_THEMES);

export function resolveThemeColors(
  themeId: string,
  appearance: "light" | "dark" | "system",
  customThemes: Array<{ id: string; label: string; appearance: string; colors_json: string }> = []
): { effectiveAppearance: "light" | "dark"; colors: Record<string, string> } {
  const effectiveAppearance: "light" | "dark" =
    appearance === "system"
      ? window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
        ? "dark"
        : "light"
      : appearance;

  const custom = customThemes.find((t) => t.id === themeId);
  if (custom) {
    try {
      return {
        effectiveAppearance: (custom.appearance as "light" | "dark") || effectiveAppearance,
        colors: JSON.parse(custom.colors_json) as Record<string, string>,
      };
    } catch {}
  }

  const base = BUILTIN_THEMES[themeId] || DEFAULT_WHITE_THEME;
  if (effectiveAppearance === "dark" && base.variants?.dark) {
    return { effectiveAppearance: "dark", colors: { ...base.colors, ...base.variants.dark } };
  }
  if (effectiveAppearance === "light" && base.variants?.light) {
    return { effectiveAppearance: "light", colors: { ...base.colors, ...base.variants.light } };
  }
  return { effectiveAppearance, colors: base.colors };
}

export function applyThemeToDocument(
  themeId: string,
  appearance: "light" | "dark" | "system",
  customThemes: Array<{ id: string; label: string; appearance: string; colors_json: string }> = [],
  overrideColors?: Record<string, string>
): void {
  const { effectiveAppearance, colors } = resolveThemeColors(themeId, appearance, customThemes);
  const c = { ...colors, ...(overrideColors || {}) };
  const root = document.documentElement;
  root.setAttribute("data-theme-id", themeId);
  root.classList.toggle("dark", effectiveAppearance === "dark");

  const map: Record<string, string | undefined> = {
    "--canvas": c.canvas,
    "--chrome": c.chrome || c.canvas,
    "--toolbar": c.toolbar || c.canvas,
    "--toolbar-foreground": c.toolbarForeground || c.text,
    "--toolbar-border": c.toolbarBorder || c.border,
    "--surface": c.surface,
    "--surface-raised": c.surfaceRaised || c.surface,
    "--surface-overlay": c.surfaceOverlay || c.surface,
    "--text": c.text,
    "--text-muted": c.textMuted || c.mutedForeground,
    "--border": c.border,
    "--input": c.input || c.border,
    "--focus": c.focus || c.accent,
    "--accent": c.accent,
    "--accent-foreground": c.accentForeground || "#ffffff",
    "--accent-surface": c.accentSurface || c.secondary,
    "--secondary": c.secondary,
    "--secondary-foreground": c.secondaryForeground || c.text,
    "--muted": c.muted,
    "--muted-foreground": c.mutedForeground || c.textMuted,
    "--sidebar": c.sidebar,
    "--sidebar-foreground": c.sidebarForeground || c.text,
    "--sidebar-muted": c.sidebarMutedForeground || c.textMuted,
    "--sidebar-row-hover": c.sidebarRowHover || c.secondary,
    "--sidebar-row-active": c.sidebarRowActive || c.accentSurface,
    "--sidebar-border": c.sidebarBorder || c.border,
    "--message-surface": c.messageSurface || c.surfaceRaised,
    "--message-foreground": c.messageForeground || c.text,
    "--code-bg": c.codeBackground || c.surfaceRaised,
    "--code-fg": c.codeForeground || c.text,
    "--terminal-bg": c.terminalBackground || "#141417",
    "--terminal-fg": c.terminalForeground || "#f4f4f5",
    "--success": c.success,
    "--warning": c.warning,
    "--error": c.error,
  };

  for (const [varName, val] of Object.entries(map)) {
    if (val) root.style.setProperty(varName, val);
  }
}
