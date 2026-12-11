import { IScreen, IScreenManager, ScreenConstructor } from "./base-screen";
import { unlockAudio } from "./core/audio/sound";
import { Point2D } from "./core/geom";
import { getOptimalCanvasSettings } from "./device-detection";
import { viewport } from "./registry";
import { GameScreen } from "./screens/game-screen";
import { StartScreen } from "./screens/start-screen";
import { max, min } from "./system";

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface IGame extends IScreenManager {}

const SCREENS: Record<string, ScreenConstructor> = {
  StartScreen,
  GameScreen,
};

const getCanvasCoordinates = (clientX: number, clientY: number): Point2D => {
  const rect = c.getBoundingClientRect();
  const relativeX = clientX - rect.left;
  const relativeY = clientY - rect.top;
  const scaleX = rect.width > 0 ? viewport.w / rect.width : 1;
  const scaleY = rect.height > 0 ? viewport.h / rect.height : 1;
  return {
    x: max(0, min(viewport.w, relativeX * scaleX)),
    y: max(0, min(viewport.h, relativeY * scaleY)),
  };
};

const pointerHandler =
  (callback: (point: Point2D) => void) =>
  (event: PointerEvent): void => {
    unlockAudio();
    if (!event.isPrimary) return;
    callback(getCanvasCoordinates(event.clientX, event.clientY));
  };

export class Game implements IGame {
  private context: CanvasRenderingContext2D;
  private screen: IScreen;

  constructor() {
    const canvasSettings = getOptimalCanvasSettings();
    this.context = c.getContext("2d", canvasSettings)!;

    let screenName = "StartScreen";
    if (import.meta.env.DEV && import.meta.env.VITE_HOME_SCREEN && SCREENS[import.meta.env.VITE_HOME_SCREEN]) {
      screenName = import.meta.env.VITE_HOME_SCREEN;
    }
    const homeScreenCtor = SCREENS[screenName] || StartScreen;
    this.screen = new homeScreenCtor(this);

    c.onpointerdown = pointerHandler((point) => this.screen.onPointerDown(point));
    c.onpointermove = pointerHandler((point) => this.screen.onPointerMove(point));
    c.onpointerup = pointerHandler((point) => this.screen.onPointerUp(point));
    c.onpointerleave = pointerHandler((point) => this.screen.onPointerLeave(point));

    window.addEventListener("resize", () => this.screen.onResize());
    window.addEventListener("keydown", () => {
      unlockAudio();
    });
    this.screen.onResize();
  }

  changeScreen(screenCtor: ScreenConstructor, ...rest: any[]): void {
    this.screen.destroy();

    c.style.cursor = "default";

    const newScreen: IScreen = new screenCtor(this, ...rest);
    newScreen.onResize();

    this.screen = newScreen;
  }

  tick(dt: number): void {
    this.screen.tick(dt);
    this.screen.render(this.context);
  }
}
