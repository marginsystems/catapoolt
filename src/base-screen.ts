import { IDisplayObject } from "./core/display";
import { Event, GamePointerEvent, PointerEventType } from "./core/event";
import { Point2D } from "./core/geom";
import { easeInOut } from "./core/tween";
import { IGame } from "./game";
import { Color, viewport, wrapContext } from "./registry";
import { floor, max, min } from "./system";

export interface ScreenConstructor {
  new (game: IGame, ...rest: any[]): BaseScreen;
}

export interface IScreen {
  onPointerDown(point: Point2D): void;
  onPointerUp(point: Point2D): void;
  onPointerMove(point: Point2D): void;
  onPointerLeave(point: Point2D): void;

  onResize(): void;
  tick(dt: number): void;
  render(context: CanvasRenderingContext2D): void;
  destroy(): void;
}

export interface IScreenManager {
  changeScreen(screenCtor: ScreenConstructor, ...rest: any[]): void;
}

export class BaseScreen implements IScreen {
  readonly FADE_IN_TIME_MS = 240;

  private alpha = 0;
  protected currentTime = 0;

  private children: IDisplayObject[] = [];

  protected bgColor = Color.OuterMeadow;

  constructor(protected game: IGame) {}

  add(...children: IDisplayObject[]): void {
    this.children.push(...children);
  }

  tick(dt: number): void {
    const clampedDt = min(dt, 50);
    for (const child of this.children) {
      child.tick(clampedDt);
    }
    this.currentTime += clampedDt;
    this.alpha = this.currentTime < this.FADE_IN_TIME_MS ? easeInOut(this.currentTime / this.FADE_IN_TIME_MS) : 1;
    this.doUpdate(clampedDt);
  }
  protected doUpdate(_dt: number): void {}

  render(context: CanvasRenderingContext2D): void {
    context.setTransform(viewport.dpr, 0, 0, viewport.dpr, 0, 0);
    context.fillStyle = this.bgColor;
    context.fillRect(0, 0, viewport.w, viewport.h);

    for (const child of this.children) {
      wrapContext(context, () => {
        context.translate(child.pos.x, child.pos.y);
        child.render(context);
      });
    }

    if (this.alpha < 1) {
      context.globalAlpha = 1 - this.alpha;
      context.fillStyle = this.bgColor;
      context.fillRect(0, 0, viewport.w, viewport.h);
      context.globalAlpha = 1;
    }
  }

  protected isTransitionComplete(): boolean {
    return this.alpha >= 1;
  }

  onResize(): void {
    const cssW = max(320, floor(window.innerWidth));
    const cssH = max(240, floor(window.innerHeight));
    const dpr = min(window.devicePixelRatio || 1, 2);

    viewport.w = cssW;
    viewport.h = cssH;
    viewport.dpr = dpr;

    c.width = floor(cssW * dpr);
    c.height = floor(cssH * dpr);
    c.style.width = `${cssW}px`;
    c.style.height = `${cssH}px`;

    this.doResize();
  }
  protected doResize(): void {}

  onPointerDown(point: Point2D): void {
    this.emitEvent(new GamePointerEvent(point.x, point.y, PointerEventType.PointerDown));
  }
  onPointerUp(point: Point2D): void {
    this.emitEvent(new GamePointerEvent(point.x, point.y, PointerEventType.PointerUp));
  }
  onPointerMove(point: Point2D): void {
    this.emitEvent(new GamePointerEvent(point.x, point.y, PointerEventType.PointerMove));
  }
  onPointerLeave(point: Point2D): void {
    this.emitEvent(new GamePointerEvent(point.x, point.y, PointerEventType.PointerLeave));
  }

  emitEvent(event: Event): void {
    for (const child of this.children) {
      child.emitEvent(event);
      if (event.isAcknowledged) return;
    }
    if (!event.isAcknowledged) {
      this.handleEvent(event);
    }
  }
  protected handleEvent(_event: Event): void {}

  destroy(): void {}
}
