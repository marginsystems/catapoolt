import { IRenderable, ITickable } from "../../core/display";
import { Point2D } from "../../core/geom";
import { Vector2D } from "../../core/vector2d";
import { Color, createRadialGradientWithStops, ShadowGradients, viewport, wrapContext } from "../../registry";
import { cos, PI, random, sin, TWO_PI } from "../../system";

type Fly = {
  tick: (dt: number) => void;
  render: (context: CanvasRenderingContext2D) => void;
};

const createFly = (
  position: Point2D,
  poopPos: Point2D,
  angle: number = random() * TWO_PI,
  ellipseRadius: Point2D = { x: 10 + random() * 18, y: 5 + random() * 14 },
  centerOffset: Point2D = { x: (random() - 0.5) * 14, y: -10 - random() * 14 },
): Fly => ({
  tick(dt: number) {
    angle += (0.002 + random() * 0.006) * dt;
    if (angle > TWO_PI) angle -= TWO_PI;

    position.x = poopPos.x + centerOffset.x + cos(angle) * ellipseRadius.x;
    position.y = poopPos.y + centerOffset.y + sin(angle) * ellipseRadius.y;
  },
  render(context: CanvasRenderingContext2D) {
    context.fillStyle = Color.Black;
    context.beginPath();
    context.arc(position.x, position.y, 1.2, 0, TWO_PI);
    context.fill();
  },
});

const WOBBLE_SPEED = 0.003;
const WOBBLE_AMPLITUDE = 1.8;
const MARGIN = 50;

export class Poop implements ITickable, IRenderable {
  position: Vector2D;

  private wobbleTime = 0;
  private isVisible = true;
  private flies: Fly[] = [];

  constructor(
    x: number,
    y: number,
    public size: number,
    private cameraPos: Point2D,
  ) {
    this.position = new Vector2D(x, y);

    const addFly = (random() * 2) | 0;
    for (let i = 0; i < 2 + addFly; i++) {
      this.flies[i] = createFly({ x, y }, this.position);
    }
  }

  tick(dt: number): void {
    const poopRadius = this.size * 0.6;
    this.isVisible =
      this.position.x + poopRadius >= this.cameraPos.x - MARGIN &&
      this.position.x - poopRadius <= this.cameraPos.x + viewport.w + MARGIN &&
      this.position.y + poopRadius >= this.cameraPos.y - MARGIN &&
      this.position.y - poopRadius <= this.cameraPos.y + viewport.h + MARGIN;

    this.wobbleTime += dt;

    for (const fly of this.flies) {
      fly.tick(dt);
    }
  }

  render(context: CanvasRenderingContext2D): void {
    if (!this.isVisible) return;

    const { x, y } = this.position;

    const shadowRadius = this.size * 0.68;
    const shadowCenterX = x + 2;
    const shadowCenterY = y + 3 + this.size * 0.45;

    wrapContext(context, () => {
      context.translate(shadowCenterX, shadowCenterY);
      context.scale(1, 0.48);

      const gradient = createRadialGradientWithStops(context, 0, 0, 0, 0, 0, shadowRadius, ShadowGradients.poop(0.28));
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(0, 0, shadowRadius, 0, TWO_PI);
      context.fill();
    });

    context.fillStyle = Color.Brown;
    context.strokeStyle = Color.BrownDark;
    context.lineWidth = 2.5;
    context.lineJoin = "round";

    const halfHeight = this.size * 0.5;
    const halfBaseWidth = this.size * 0.6;

    context.beginPath();
    for (let i = 0; i < 3; i++) {
      const currentAngle = -PI / 2 + (i * TWO_PI) / 3;
      const nextAngle = -PI / 2 + ((i + 1) * TWO_PI) / 3;

      this.drawWobbleLine(
        context,
        x + cos(currentAngle) * halfBaseWidth,
        y + sin(currentAngle) * halfHeight,
        x + cos(nextAngle) * halfBaseWidth,
        y + sin(nextAngle) * halfHeight,
        i,
        8,
      );
    }
    context.closePath();
    context.fill();
    context.stroke();

    for (const fly of this.flies) {
      fly.render(context);
    }
  }

  private drawWobbleLine(
    context: CanvasRenderingContext2D,
    startX: number,
    startY: number,
    endX: number,
    endY: number,
    index: number,
    segments: number = 8,
  ): void {
    const deltaX = (endX - startX) / segments;
    const deltaY = (endY - startY) / segments;

    if (index === 0) {
      context.moveTo(startX, startY);
    }

    for (let i = 1; i <= segments; i++) {
      const t = i / segments;
      const baseX = startX + deltaX * i;
      const baseY = startY + deltaY * i;

      const perpX = -deltaY / segments;
      const perpY = deltaX / segments;

      const wobble = sin(this.wobbleTime * WOBBLE_SPEED + t * PI * 4) * WOBBLE_AMPLITUDE;
      context.lineTo(baseX + perpX * wobble, baseY + perpY * wobble);
    }
  }
}
