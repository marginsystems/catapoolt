import { Color, createRadialGradientWithStops, rgba, ShadowGradients, viewport, wrapContext } from "../registry";
import { IGameFieldSizeProvider } from "../screens/game/game-field";
import { VehicleOptions as VehicleControls } from "../screens/game/game-scene";
import { abs, atan2, cos, hypot, isDev, random, sin, TWO_PI } from "../system";
import { IRenderable, ITickable } from "./display";
import { Point2D } from "./geom";
import { vecAdd, vecDist, vecRandom, vecSub, Vector2D } from "./vector2d";

export interface VehicleOptions {
  maxSpeed?: number;
  maxForce?: number;
  size?: number;
  wanderRadius?: number;
  wanderDistance?: number;
  wanderChange?: number;
  separationRadius?: number;
  separationWeight?: number;
  fleeRadius?: number;
  fleeWeight?: number;
  color?: string;
  strokeColor?: string;
  strokeWidth?: number;
}

const isInBounds = (worldPos: Point2D, cameraPos: Point2D, radius: number, margin: number = 60): boolean =>
  worldPos.x + radius >= cameraPos.x - margin &&
  worldPos.x - radius <= cameraPos.x + viewport.w + margin &&
  worldPos.y + radius >= cameraPos.y - margin &&
  worldPos.y - radius <= cameraPos.y + viewport.h + margin;

export class Vehicle implements ITickable, IRenderable {
  public position: Vector2D;
  public velocity: Vector2D;
  public acceleration: Vector2D;
  public maxSpeed: number;
  public maxForce: number;
  public size: number;
  public wanderTheta: number;
  public wanderRadius: number;
  public wanderDistance: number;
  public wanderChange: number;
  public separationRadius: number;
  public separationWeight: number;
  public fleeRadius: number;
  public fleeWeight: number;
  public color: string;
  public strokeColor: string;
  public strokeWidth: number;

  public tailLength: number = 2.2;
  public tailNodes: number = 14;
  public tailHistory: Array<{ x: number; y: number }> = [];

  isVisible: boolean = true;
  drawDebug: boolean = false;

  constructor(
    x: number,
    y: number,
    options: VehicleOptions,
    private vehicles: Vehicle[],
    public catPos: Vector2D,
    private gameField: IGameFieldSizeProvider,
    private controls: VehicleControls,
    private cameraPos: Point2D,
  ) {
    this.position = new Vector2D(x, y);
    this.velocity = vecRandom();
    this.acceleration = new Vector2D(0, 0);

    this.maxSpeed = options.maxSpeed ?? 2;
    this.maxForce = options.maxForce ?? 0.05;
    this.size = options.size ?? 7;

    this.wanderTheta = random() * TWO_PI;
    this.wanderRadius = options.wanderRadius ?? 25;
    this.wanderDistance = options.wanderDistance ?? 80;
    this.wanderChange = options.wanderChange ?? 0.3;

    this.separationRadius = options.separationRadius ?? 25;
    this.separationWeight = options.separationWeight ?? 1.5;

    this.fleeRadius = options.fleeRadius ?? 100;
    this.fleeWeight = options.fleeWeight ?? 2.0;

    this.color = options.color ?? Color.Gray;
    this.strokeColor = options.strokeColor ?? Color.MouseOutline;
    this.strokeWidth = options.strokeWidth ?? 1.5;

    for (let i = 0; i < this.tailNodes; i++) {
      this.tailHistory[i] = { x: this.position.x, y: this.position.y };
    }
  }

  tick(_dt: number): void {
    this.wanderTheta += (random() - 0.5) * 2 * this.wanderChange;

    const circlePos = this.velocity.copy();
    circlePos.normalize();
    circlePos.mult(this.wanderDistance);
    circlePos.add(this.position);

    const h = this.velocity.heading();
    const circleOffset = new Vector2D(
      this.wanderRadius * cos(this.wanderTheta + h),
      this.wanderRadius * sin(this.wanderTheta + h),
    );

    const target = vecAdd(circlePos, circleOffset);
    const desired = vecSub(target, this.position);
    desired.setMag(this.maxSpeed);

    const steer = vecSub(desired, this.velocity);
    steer.limit(this.maxForce);
    this.applyForce(steer);

    const separationSteer = new Vector2D(0, 0);
    let separationCount = 0;

    for (const other of this.vehicles) {
      const distance = vecDist(this.position, other.position);
      if (distance > 0 && distance < this.separationRadius) {
        const diff = vecSub(this.position, other.position);
        diff.normalize();
        diff.div(distance);
        separationSteer.add(diff);
        separationCount++;
      }
    }

    if (separationCount > 0) {
      separationSteer.div(separationCount);
      separationSteer.normalize();
      separationSteer.mult(this.maxSpeed);
      separationSteer.sub(this.velocity);
      separationSteer.limit(this.maxForce * this.separationWeight);
    }
    this.applyForce(separationSteer);

    const boundarySteer = new Vector2D(0, 0);
    const avoidanceForce = this.maxSpeed * 2;
    const avoidanceDistance = this.controls.boundaryAvoidance;
    const fieldWidth = this.gameField.width;
    const fieldHeight = this.gameField.height;

    if (this.position.x < avoidanceDistance) {
      boundarySteer.x += avoidanceForce * ((avoidanceDistance - this.position.x) / avoidanceDistance);
    }
    if (this.position.x > fieldWidth - avoidanceDistance) {
      boundarySteer.x -= avoidanceForce * ((this.position.x - (fieldWidth - avoidanceDistance)) / avoidanceDistance);
    }
    if (this.position.y < avoidanceDistance) {
      boundarySteer.y += avoidanceForce * ((avoidanceDistance - this.position.y) / avoidanceDistance);
    }
    if (this.position.y > fieldHeight - avoidanceDistance) {
      boundarySteer.y -= avoidanceForce * ((this.position.y - (fieldHeight - avoidanceDistance)) / avoidanceDistance);
    }

    if (boundarySteer.mag() > 0) {
      boundarySteer.normalize();
      boundarySteer.mult(this.maxSpeed);
      boundarySteer.sub(this.velocity);
      boundarySteer.limit(this.maxForce);
    }
    this.applyForce(boundarySteer);

    const distance = vecDist(this.position, this.catPos);
    if (distance <= this.fleeRadius) {
      const fleeDesired = vecSub(this.position, this.catPos);
      fleeDesired.setMag(this.maxSpeed);

      const fleeSteer = vecSub(fleeDesired, this.velocity);
      fleeSteer.limit(this.maxForce);

      const fleeStrength = (this.fleeRadius - distance) / this.fleeRadius;
      fleeSteer.mult(fleeStrength * this.fleeWeight);
      this.applyForce(fleeSteer);
    }

    this.velocity.add(this.acceleration);
    this.velocity.limit(this.maxSpeed);
    this.position.add(this.velocity);
    this.acceleration.mult(0);

    const isMovingLeft = this.velocity.x < 0;
    const baseWidth = this.size * 3.8;
    const leftBase = -baseWidth / 2;
    const rightBase = baseWidth / 2;
    const tailAttachX = this.position.x + (isMovingLeft ? rightBase - 2 : leftBase + 2);
    const tailAttachY = this.position.y + this.size * 0.55;

    this.tailHistory[0] = { x: tailAttachX, y: tailAttachY };
    for (let i = 1; i < this.tailNodes; i++) {
      const prevNode = this.tailHistory[i - 1];
      const currentNode = this.tailHistory[i];
      const nodeAngle = atan2(currentNode.y - prevNode.y, currentNode.x - prevNode.x);
      this.tailHistory[i] = {
        x: prevNode.x + this.tailLength * cos(nodeAngle),
        y: prevNode.y + this.tailLength * sin(nodeAngle),
      };
    }

    const gameFieldWidth = this.gameField.width;
    const gameFieldHeight = this.gameField.height;
    if (this.position.x < this.size + 6) {
      this.position.x = this.size + 6;
      this.velocity.x = abs(this.velocity.x);
    }
    if (this.position.x > gameFieldWidth - this.size - 6) {
      this.position.x = gameFieldWidth - this.size - 6;
      this.velocity.x = -abs(this.velocity.x);
    }
    if (this.position.y < this.size + 6) {
      this.position.y = this.size + 6;
      this.velocity.y = abs(this.velocity.y);
    }
    if (this.position.y > gameFieldHeight - this.size - 6) {
      this.position.y = gameFieldHeight - this.size - 6;
      this.velocity.y = -abs(this.velocity.y);
    }

    this.isVisible = isInBounds(this.position, this.cameraPos, this.size * 2.5);
    this.drawDebug = this.controls.showDebug;
  }

  private applyForce(force: Vector2D): void {
    this.acceleration.add(force);
  }

  render(context: CanvasRenderingContext2D): void {
    if (!this.isVisible) return;

    const { tailHistory, position, velocity, size, strokeWidth, strokeColor, color } = this;

    // Tail behind body
    if (tailHistory.length >= 2) {
      context.strokeStyle = "#b88a84";
      context.lineWidth = 1.8;
      context.lineCap = context.lineJoin = "round";
      context.beginPath();
      context.moveTo(tailHistory[0].x, tailHistory[0].y);
      for (let i = 1; i < tailHistory.length; i++) {
        context.lineTo(tailHistory[i].x, tailHistory[i].y);
      }
      context.stroke();
    }

    // Soft ground shadow
    const shadowX = position.x;
    const shadowY = position.y + size * 0.8;
    const shadowRadius = size * 2;
    wrapContext(context, () => {
      context.translate(shadowX, shadowY);
      context.scale(1, 0.4);
      const gradient = createRadialGradientWithStops(context, 0, 0, 0, 0, 0, shadowRadius, ShadowGradients.vehicle());
      context.fillStyle = gradient;
      context.beginPath();
      context.arc(0, 0, shadowRadius, 0, TWO_PI);
      context.fill();
    });

    const isMovingLeft = velocity.x < 0;

    wrapContext(context, () => {
      context.translate(position.x, position.y);

      const baseWidth = size * 3.8;
      const height = size * 1.65;
      const roundedCornerRadius = size;

      const leftBase = -baseWidth / 2;
      const rightBase = baseWidth / 2;
      const topPoint = baseWidth * 0.14 * (isMovingLeft ? 1 : -1);
      const baseY = height / 2;
      const topY = -height / 2;

      context.fillStyle = color;
      context.strokeStyle = strokeColor;
      context.lineWidth = strokeWidth;
      context.lineJoin = "round";

      context.beginPath();
      context.moveTo(leftBase, baseY);
      context.lineTo(rightBase, baseY);

      const rightToTopDx = topPoint - rightBase;
      const rightToTopDy = topY - baseY;
      const rightToTopLength = hypot(rightToTopDx, rightToTopDy);
      const rightCornerStartX = topPoint - (rightToTopDx / rightToTopLength) * roundedCornerRadius;
      const rightCornerStartY = topY - (rightToTopDy / rightToTopLength) * roundedCornerRadius;
      context.lineTo(rightCornerStartX, rightCornerStartY);

      const leftToTopDx = topPoint - leftBase;
      const leftToTopDy = topY - baseY;
      const leftToTopLength = hypot(leftToTopDx, leftToTopDy);
      const leftCornerStartX = topPoint - (leftToTopDx / leftToTopLength) * roundedCornerRadius;
      const leftCornerStartY = topY - (leftToTopDy / leftToTopLength) * roundedCornerRadius;

      context.quadraticCurveTo(topPoint, topY, leftCornerStartX, leftCornerStartY);
      context.closePath();
      context.fill();
      context.stroke();

      // Cute round mouse ear
      const earX = isMovingLeft ? leftBase + baseWidth * 0.34 : rightBase - baseWidth * 0.34;
      const earY = topY + 2;
      context.fillStyle = color;
      context.beginPath();
      context.arc(earX, earY, size * 0.44, 0, TWO_PI);
      context.fill();
      context.stroke();

      context.fillStyle = Color.MousePink;
      context.beginPath();
      context.arc(earX, earY, size * 0.22, 0, TWO_PI);
      context.fill();

      // Tiny dark eye
      const eyeX = isMovingLeft ? leftBase + baseWidth * 0.2 : rightBase - baseWidth * 0.2;
      context.fillStyle = Color.Black;
      context.beginPath();
      context.arc(eyeX, baseY - height * 0.34, 1.35, 0, TWO_PI);
      context.fill();

      // Tiny pink nose
      context.fillStyle = Color.MousePink;
      context.beginPath();
      context.arc(isMovingLeft ? leftBase + 1 : rightBase - 1, baseY - 2, size * 0.24, 0, TWO_PI);
      context.fill();
    });

    if (isDev && this.drawDebug) {
      drawWanderDebug(context, this);
      drawFleeDebug(context, this);
    }
  }
}

function drawWanderDebug(context: CanvasRenderingContext2D, vehicle: Vehicle): void {
  const circlePos = vehicle.velocity.copy();
  circlePos.normalize();
  circlePos.mult(vehicle.wanderDistance);
  circlePos.add(vehicle.position);

  const h = vehicle.velocity.heading();
  const circleOffset = new Vector2D(
    vehicle.wanderRadius * cos(vehicle.wanderTheta + h),
    vehicle.wanderRadius * sin(vehicle.wanderTheta + h),
  );
  const target = vecAdd(circlePos, circleOffset);

  context.strokeStyle = Color.Red;
  context.lineWidth = 1;
  context.fillStyle = rgba(Color.RedRGB, 0.1);

  context.beginPath();
  context.arc(circlePos.x, circlePos.y, vehicle.wanderRadius, 0, TWO_PI);
  context.stroke();

  context.beginPath();
  context.arc(target.x, target.y, 2, 0, TWO_PI);
  context.fill();
}

function drawFleeDebug(
  context: CanvasRenderingContext2D,
  vehicle: Vehicle,
  mousePosition: Vector2D = vehicle.catPos,
): void {
  const distance = vecDist(vehicle.position, mousePosition);
  context.strokeStyle = Color.LightBlue;
  context.lineWidth = 1;
  context.setLineDash([5, 5]);
  context.beginPath();
  context.arc(vehicle.position.x, vehicle.position.y, vehicle.fleeRadius, 0, TWO_PI);
  context.stroke();
  if (distance < vehicle.fleeRadius) {
    context.strokeStyle = Color.Orange;
    context.lineWidth = 2;
    context.setLineDash([]);
    context.beginPath();
    context.moveTo(vehicle.position.x, vehicle.position.y);
    context.lineTo(mousePosition.x, mousePosition.y);
    context.stroke();
  }
  context.setLineDash([]);
}
