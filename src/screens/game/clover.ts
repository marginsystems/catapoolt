import { ICollidable, IRenderable, ITickable } from "../../core/display";
import { clonePoint, Point2D } from "../../core/geom";
import { Color, viewport, wrapContext } from "../../registry";
import { cos, hypot, max, PI, random, sin, TWO_PI } from "../../system";
import { IGameFieldSizeProvider } from "./game-field";

const MAX_LIFE_TIME = 4500; // Slightly friendlier 4.5s window so players can spot & pounce on it
const MIN_ALPHA = 0.2;

export class Clover implements ITickable, IRenderable, ICollidable {
  position: Point2D;
  alpha: number = 1.0;

  isVisible: boolean = true;

  private lifeTime: number = 0;
  isActive: boolean = true;

  collectedThisWave = false;
  lastPosition: Point2D | null = null;

  constructor(
    private gameField: IGameFieldSizeProvider,
    private cameraPos: Point2D,
    public size: number = 22,
  ) {
    this.position = this.getRandomPosition();
    this.lastPosition = clonePoint(this.position);
  }

  tick(dt: number): void {
    if (!this.isActive || this.collectedThisWave) return;

    const x = this.position.x;
    const y = this.position.y;
    const margin = this.size * 2;

    this.isVisible =
      x >= this.cameraPos.x - margin &&
      x <= this.cameraPos.x + viewport.w + margin &&
      y >= this.cameraPos.y - margin &&
      y <= this.cameraPos.y + viewport.h + margin;

    this.lifeTime += dt;
    const remaining = max(0, 1 - this.lifeTime / MAX_LIFE_TIME);
    this.alpha = max(MIN_ALPHA, 0.25 + remaining * 0.75);

    if (this.lifeTime >= MAX_LIFE_TIME) {
      this.reposition();
    }
  }

  render(context: CanvasRenderingContext2D): void {
    if (!this.isActive || this.collectedThisWave || !this.isVisible) return;

    const remaining = max(0, 1 - this.lifeTime / MAX_LIFE_TIME);
    const pulse = 1 + sin(this.lifeTime * 0.006) * 0.06;

    wrapContext(context, () => {
      context.translate(this.position.x, this.position.y);
      context.globalAlpha = this.alpha;

      // Subtle countdown ring around the clover
      context.strokeStyle = "rgba(45, 134, 83, 0.35)";
      context.lineWidth = 2;
      context.beginPath();
      context.arc(0, 0, this.size * 0.92, -PI / 2, -PI / 2 + TWO_PI * remaining);
      context.stroke();

      context.scale(pulse, pulse);

      // Soft ground shadow
      context.fillStyle = "rgba(31, 26, 23, 0.12)";
      context.beginPath();
      context.ellipse(0, this.size * 0.48, this.size * 0.45, this.size * 0.2, 0, 0, TWO_PI);
      context.fill();

      // Stem
      context.strokeStyle = Color.CloverLeaf;
      context.lineWidth = 2.4;
      context.lineCap = "round";
      context.beginPath();
      context.moveTo(0, 2);
      context.quadraticCurveTo(3, 10, 6, 14);
      context.stroke();

      // Four crisp clover leaves
      const leafDist = this.size * 0.28;
      const leafRadius = this.size * 0.27;
      for (let i = 0; i < 4; i++) {
        const angle = (i * PI) / 2 + PI / 4;
        const lx = cos(angle) * leafDist;
        const ly = sin(angle) * leafDist;

        context.fillStyle = Color.CloverLeaf;
        context.strokeStyle = Color.Black;
        context.lineWidth = 1.4;
        context.beginPath();
        context.arc(lx, ly, leafRadius, 0, TWO_PI);
        context.fill();
        context.stroke();

        // Tiny bright highlight dot on each leaf
        context.fillStyle = Color.CloverHighlight;
        context.beginPath();
        context.arc(lx - 1.2, ly - 1.2, leafRadius * 0.32, 0, TWO_PI);
        context.fill();
      }
    });
  }

  reposition(): void {
    this.position = this.getRandomPosition();
    this.lifeTime = 0;
    this.alpha = 1.0;
    this.lastPosition = clonePoint(this.position);
  }

  collect(): void {
    this.isActive = false;
    this.collectedThisWave = true;
  }

  private getRandomPosition(
    fieldWidth: number = this.gameField.width,
    fieldHeight: number = this.gameField.height,
  ): { x: number; y: number } {
    const pad = 64;
    const minDistance = 300;
    const maxAttempts = 20;
    let attempts = 0;

    while (attempts < maxAttempts) {
      const x = pad + random() * (fieldWidth - pad * 2);
      const y = pad + random() * (fieldHeight - pad * 2);

      if (!this.lastPosition) {
        return { x, y };
      }

      const distance = hypot(x - this.lastPosition.x, y - this.lastPosition.y);
      if (distance >= minDistance) {
        return { x, y };
      }

      attempts++;
    }

    return {
      x: pad + random() * (fieldWidth - pad * 2),
      y: pad + random() * (fieldHeight - pad * 2),
    };
  }
}
