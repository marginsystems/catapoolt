import { IRenderable, ITickable } from "../../core/display";
import { Point2D } from "../../core/geom";
import { vecDist } from "../../core/vector2d";
import { Vehicle } from "../../core/vehicle";
import { Color, viewport, wrapContext } from "../../registry";
import { abs, atan2, tan } from "../../system";
import { Cat, MAX_STAMINA } from "./cat";
import { Clover } from "./clover";

export class HUD implements ITickable, IRenderable {
  constructor(
    private cat: Cat,
    private enemies: Vehicle[],
    private getClover: () => Clover | null,
    private cameraPos: Point2D,
  ) {}

  tick(_dt: number): void {
    // Off-screen indicators are derived live from camera & world positions
  }

  render(context: CanvasRenderingContext2D): void {
    this.drawOffScreenMiceIndicators(context);
    this.drawOffScreenCloverIndicator(context);
  }

  private isPositionVisible(worldPos: Point2D): boolean {
    return (
      worldPos.x >= this.cameraPos.x &&
      worldPos.x <= this.cameraPos.x + viewport.w &&
      worldPos.y >= this.cameraPos.y &&
      worldPos.y <= this.cameraPos.y + viewport.h
    );
  }

  private isAnyVehicleVisible(): boolean {
    for (const vehicle of this.enemies) {
      if (this.isPositionVisible(vehicle.position)) {
        return true;
      }
    }
    return false;
  }

  private drawOffScreenMiceIndicators(context: CanvasRenderingContext2D): void {
    if (this.isAnyVehicleVisible()) return;

    const offScreenVehicles = this.enemies
      .filter((vehicle) => !this.isPositionVisible(vehicle.position))
      .map((vehicle) => ({
        vehicle,
        distance: vecDist(vehicle.position, this.cat.position),
      }))
      .sort((a, b) => a.distance - b.distance)
      .slice(0, 5);

    const screenCenterX = viewport.w / 2;
    const screenCenterY = viewport.h / 2;

    for (const { vehicle } of offScreenVehicles) {
      const edgePos = this.getScreenEdgePosition(vehicle.position.x, vehicle.position.y, 26);
      const relativeX = vehicle.position.x - (this.cameraPos.x + screenCenterX);
      const relativeY = vehicle.position.y - (this.cameraPos.y + screenCenterY);
      const angle = atan2(relativeY, relativeX);
      const s = 9;

      wrapContext(context, () => {
        context.translate(edgePos.x, edgePos.y);
        context.rotate(angle);

        context.fillStyle = Color.Terracotta;
        context.strokeStyle = Color.White;
        context.lineWidth = 2;
        context.lineJoin = "round";

        context.beginPath();
        context.moveTo(s + 2, 0);
        context.lineTo(-s, -s * 0.78);
        context.lineTo(-s * 0.55, 0);
        context.lineTo(-s, s * 0.78);
        context.closePath();
        context.fill();
        context.stroke();
      });
    }
  }

  private drawOffScreenCloverIndicator(context: CanvasRenderingContext2D): void {
    const clover = this.getClover();
    if (!clover || !clover.isActive || clover.collectedThisWave) return;
    if (this.cat.currentStamina > MAX_STAMINA * 0.7) return;
    if (this.isPositionVisible(clover.position)) return;

    const screenCenterX = viewport.w / 2;
    const screenCenterY = viewport.h / 2;
    const edgePos = this.getScreenEdgePosition(clover.position.x, clover.position.y, 28);
    const relativeX = clover.position.x - (this.cameraPos.x + screenCenterX);
    const relativeY = clover.position.y - (this.cameraPos.y + screenCenterY);
    const angle = atan2(relativeY, relativeX);
    const s = 9;

    wrapContext(context, () => {
      context.translate(edgePos.x, edgePos.y);
      context.rotate(angle);

      context.fillStyle = Color.CloverLeaf;
      context.strokeStyle = Color.White;
      context.lineWidth = 2;
      context.lineJoin = "round";

      context.beginPath();
      context.moveTo(s + 2, 0);
      context.lineTo(-s * 0.85, -s * 0.72);
      context.lineTo(-s * 0.4, 0);
      context.lineTo(-s * 0.85, s * 0.72);
      context.closePath();
      context.fill();
      context.stroke();
    });
  }

  private getScreenEdgePosition(worldX: number, worldY: number, margin: number): { x: number; y: number } {
    const screenCenterX = viewport.w / 2;
    const screenCenterY = viewport.h / 2;
    const topSafe = 68;
    const bottomSafe = 78;

    const relativeX = worldX - (this.cameraPos.x + screenCenterX);
    const relativeY = worldY - (this.cameraPos.y + screenCenterY);
    const angle = atan2(relativeY, relativeX);

    const halfWidth = viewport.w / 2 - margin;
    const halfHeightTop = screenCenterY - topSafe;
    const halfHeightBottom = screenCenterY - bottomSafe;
    const halfHeight = relativeY < 0 ? halfHeightTop : halfHeightBottom;

    let edgeX: number;
    let edgeY: number;

    const absAngle = abs(angle);
    if (absAngle <= atan2(halfHeight, halfWidth)) {
      if (relativeX > 0) {
        edgeX = viewport.w - margin;
        edgeY = screenCenterY + halfWidth * tan(angle);
      } else {
        edgeX = margin;
        edgeY = screenCenterY - halfWidth * tan(angle);
      }
    } else {
      if (relativeY > 0) {
        edgeX = screenCenterX + halfHeight / tan(angle);
        edgeY = viewport.h - bottomSafe;
      } else {
        edgeX = screenCenterX - halfHeight / tan(angle);
        edgeY = topSafe;
      }
    }

    return { x: edgeX, y: edgeY };
  }
}
