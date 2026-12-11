import { ITickable } from "../../core/display";
import { Point2D } from "../../core/geom";
import { Vector2D } from "../../core/vector2d";
import { viewport } from "../../registry";
import { max, min } from "../../system";
import { GameField } from "./game-field";

export class Camera implements ITickable {
  private initialized = false;

  constructor(
    private target: Point2D,
    private gameField: GameField,
    public readonly position: Point2D = { x: 0, y: 0 },
    private tempWorldPos: Vector2D = new Vector2D(0, 0),
  ) {}

  tick(dt: number): void {
    const { position, target, gameField } = this;
    const desiredX = target.x - viewport.w / 2;
    const desiredY = target.y - viewport.h / 2;

    const totalW = gameField.width + gameField.bufferZone * 2;
    const totalH = gameField.height + gameField.bufferZone * 2;

    const clampedX =
      viewport.w >= totalW
        ? (gameField.width - viewport.w) / 2
        : max(-gameField.bufferZone, min(gameField.width + gameField.bufferZone - viewport.w, desiredX));

    const clampedY =
      viewport.h >= totalH
        ? (gameField.height - viewport.h) / 2
        : max(-gameField.bufferZone, min(gameField.height + gameField.bufferZone - viewport.h, desiredY));

    if (!this.initialized) {
      position.x = clampedX;
      position.y = clampedY;
      this.initialized = true;
    } else {
      const follow = min(1, dt * 0.014);
      position.x += (clampedX - position.x) * follow;
      position.y += (clampedY - position.y) * follow;
    }
  }

  screenToWorld(x: number, y: number): Vector2D {
    return this.tempWorldPos.set(x + this.position.x, y + this.position.y);
  }
}
