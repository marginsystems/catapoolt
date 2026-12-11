import { floor } from "./system";

export const GAME_WIDTH = 800;
export const GAME_HEIGHT = 600;

export const viewport = {
  w: 800,
  h: 600,
  dpr: 1,
};

export const isVerticalLayout = (): boolean => window.innerHeight > window.innerWidth;

export const HIGH_SCORE_KEY = "catapoolt_highScore";
const BEST_RUN_KEY = "catapoolt_bestRun_v2";

export interface BestRun {
  score: number;
  mice: number;
  wave: number;
}

export const loadBestRun = (): BestRun => {
  let best: BestRun = { score: 0, mice: 0, wave: 0 };
  try {
    const raw = localStorage.getItem(BEST_RUN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<BestRun>;
      best = {
        score: Number(parsed.score) || 0,
        mice: Number(parsed.mice) || 0,
        wave: Number(parsed.wave) || 0,
      };
    }
    const legacyMice = parseInt(localStorage.getItem(HIGH_SCORE_KEY) || "0", 10) || 0;
    if (legacyMice > best.mice) {
      best.mice = legacyMice;
      if (best.score < legacyMice * 100) {
        best.score = legacyMice * 100;
      }
      if (best.wave === 0) best.wave = 1;
    }
  } catch {
    // Ignore storage access failures in strict sandboxes
  }
  return best;
};

export const saveBestRun = (score: number, mice: number, wave: number): { best: BestRun; isNewRecord: boolean } => {
  const prev = loadBestRun();
  const isNewRecord = score > prev.score && score > 0;
  const best: BestRun = {
    score: Math.max(prev.score, score),
    mice: Math.max(prev.mice, mice),
    wave: Math.max(prev.wave, wave),
  };
  try {
    localStorage.setItem(BEST_RUN_KEY, JSON.stringify(best));
    localStorage.setItem(HIGH_SCORE_KEY, String(best.mice));
  } catch {
    // Ignore storage access failures
  }
  return { best, isNewRecord };
};

let lastReportedScore = -1;
let lastReportedCheckpoint = "";

export const resetOwaScoreSession = (): void => {
  lastReportedScore = -1;
  lastReportedCheckpoint = "";
};

export const reportOwaScore = (score: number, checkpoint?: string): void => {
  const cleanScore = Math.max(0, Math.round(score));
  const cp = checkpoint ?? "";
  if (cleanScore === lastReportedScore && cp === lastReportedCheckpoint) return;
  if (cleanScore === 0 && cp !== "game-over") return;
  lastReportedScore = cleanScore;
  lastReportedCheckpoint = cp;
  try {
    window.OWA?.score?.(cleanScore, cp ? { unit: "pts", checkpoint: cp } : { unit: "pts" });
  } catch {
    // Never break gameplay if host bridge throws
  }
};

export const getAdaptiveFontSize = (originalSize: number, textLength: number, maxWidthRatio: number): number => {
  const maxAllowedWidth = viewport.w * maxWidthRatio;
  const estimatedWidth = textLength * originalSize * 0.6;
  return estimatedWidth > maxAllowedWidth ? floor(maxAllowedWidth / textLength / 0.6) : originalSize;
};

export const enum Color {
  Black = "#1d1917",
  White = "#faf6ee",
  Lawn = "#f4efe4",
  OuterMeadow = "#d5ddc4",
  LawnTuft = "#bcc7a4",
  CourtyardTrim = "#b86342",
  Terracotta = "#c95134",
  DarkGray = "#3e352d",
  LightGray = "#d5ddc4",
  VeryLightGray = "#f4efe4",
  Brown = "#6b4423",
  BrownDark = "#472c15",
  MediumGray = "#9c9184",
  DarkerGray = "#665c52",
  ForestGreen = "#339c5d",
  CloverLeaf = "#2d8653",
  CloverHighlight = "#59b87e",
  Blue = "#4444ff",
  Red = "#c95134",
  LightBlue = "#0066ff",
  Orange = "#d07d24",
  LightCoral = "#df6e52",
  Tomato = "#c95134",
  Gray = "#72685f",
  MouseOutline = "#3e352d",
  MousePink = "#d9938c",
  LightSilver = "#e6decb",
  WhiteSmoke = "#faf6ee",
  Silver = "#c8bea9",
  DarkGray2 = "#887c70",
  BrightGreen = "#2d8653",
  DarkSlateGray = "#2a2c35",
  BrightGreen2 = "#2d8653",
  // For RGB values
  SkyBlue = "201, 81, 52",
  DarkRed = "193, 57, 43",
  BlackRGB = "31, 26, 23",
  RedRGB = "201, 81, 52",
}

export const rgba = (color: string, alpha: number): string => `rgba(${color}, ${alpha})`;

export const rgbaValues = (red: number, green: number, blue: number, alpha: number): string =>
  `rgba(${red}, ${green}, ${blue}, ${alpha})`;

export type ColorStop = [number, number, number, number, number?];

export const createGradientWithStops = (gradient: CanvasGradient, colorStops: ColorStop[]): CanvasGradient => {
  for (const [offset, r, g, b, a = 1] of colorStops) {
    gradient.addColorStop(offset, `rgba(${r}, ${g}, ${b}, ${a})`);
  }
  return gradient;
};

export const createLinearGradientWithStops = (
  context: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  colorStops: ColorStop[],
): CanvasGradient => createGradientWithStops(context.createLinearGradient(x1, y1, x2, y2), colorStops);

export const createRadialGradientWithStops = (
  context: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  colorStops: ColorStop[],
): CanvasGradient => createGradientWithStops(context.createRadialGradient(x1, y1, r1, x2, y2, r2), colorStops);

export const wrapContext = (context: CanvasRenderingContext2D, callback: () => void): void => {
  context.save();
  callback();
  context.restore();
};

export const ShadowGradients = {
  poop: (alpha: number): ColorStop[] => [
    [0, 31, 26, 23, alpha],
    [1, 31, 26, 23, 0],
  ],
  cat: (): ColorStop[] => [
    [0, 31, 26, 23, 0.34],
    [0.65, 31, 26, 23, 0.24],
    [1, 31, 26, 23, 0],
  ],
  vehicle: (): ColorStop[] => [
    [0, 31, 26, 23, 0.2],
    [0.7, 31, 26, 23, 0.1],
    [1, 31, 26, 23, 0],
  ],
};
