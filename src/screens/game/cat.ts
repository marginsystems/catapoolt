import { playSound, Sound } from "../../core/audio/sound";
import { ICollidable, IRenderable, ITickable } from "../../core/display";
import { Point2D } from "../../core/geom";
import { signal } from "../../core/signal";
import { easeInOut } from "../../core/tween";
import { vecDist, vecMult, vecSub, Vector2D } from "../../core/vector2d";
import { Color, rgba, wrapContext } from "../../registry";
import { abs, cos, max, min, random, sin, TWO_PI } from "../../system";
import { drawHead } from "./cat-head";
import { CatShadow } from "./cat-shadow";
import { SoftBlob } from "./soft-blob";
import { Tail } from "./tail";

const MASS = 1;
const GRAVITY = 0.5;
const BOUNCE_DAMPING = 0.7;
const MAX_BOUNCES = 3;
const PREDICTIVE_STEPS = 150;
const PREDICTIVE_STEP_SIZE = 0.5;
const LAUNCH_POWER = 0.05;
const MAX_LAUNCH_POWER = 0.15;
const JUMP_HEIGHT_MULT = 1.2;
export const MAX_STAMINA = 100;
export const MAX_INFRACTION_LEVEL = 10;

export class Cat implements ITickable, IRenderable {
  readonly staminaEmptySignal = signal<boolean>(false);
  readonly staminaChangeSignal = signal<number>(100);
  readonly landingSignal = signal<Point2D | null>(null);
  readonly flightEndedSignal = signal<boolean>(false);

  position: Vector2D;
  debugDraw: boolean = false;

  catHeight = 50;
  z = 0;

  private velocity: Vector2D;
  private velocityZ = 0;
  private bounceCount = 0;
  private isFlying = false;

  isDragging = false;
  private dragStartPos: Vector2D;

  maxDragDistance = 200;

  private lastClickTime = 0;

  private _isDeflating = false;
  private deflationStartTime = 0;
  private deflationStartValue = 0;
  private deflationTargetValue = 0;

  private purgeProtectionTime = 0;

  private headOffsetY = 0;
  private maxHeadOffset = 0;
  private headOscillationX = 0;
  private oscillationTime = 0;
  private pulseTime = 0;

  currentStamina = 100;
  private shouldTriggerGameOverAfterLanding = false;

  inflationLevel = 0;
  private baseBodyArea: number = 0;
  showOnboardingRing = false;
  silent = false;

  readonly shadow: CatShadow;
  readonly body: SoftBlob;
  private tail: Tail;

  curPointerPos: Point2D = {
    x: 0,
    y: 0,
  };

  constructor(
    public radius: number,
    public screenWidth: number,
    public screenHeight: number,
    posX: number = screenWidth / 2,
    posY: number = screenHeight / 2 - 1,
  ) {
    this.position = new Vector2D(posX, posY);
    this.velocity = new Vector2D(0, 0);
    this.dragStartPos = new Vector2D(posX, posY);

    this.body = new SoftBlob(posX, posY, 20, 36, 1.5, 12);
    this.baseBodyArea = this.body.baseArea;

    const anchor = this.body.getExtremestPoint(random() < 0.5 ? 1 : -1);
    this.tail = new Tail(anchor.point, this.body, 8, 15, 12);

    this.shadow = new CatShadow(this);
  }

  getFloorLevel(): number {
    return this.position.y + this.catHeight + this.z;
  }

  get inFlight(): boolean {
    return this.isFlying;
  }

  render(context: CanvasRenderingContext2D): void {
    // Subtle pulsing grab/purge cue ring around floor shadow when idle on first turn or full belly
    if (!this.isFlying && !this.isDragging && (this.showOnboardingRing || this.isFullyInflated)) {
      const wave = (this.pulseTime * 0.0014) % 1;
      const ringRadius = 46 + wave * 28;
      const ringAlpha = (1 - wave) * (this.isFullyInflated ? 0.65 : 0.42);
      wrapContext(context, () => {
        context.translate(this.position.x, this.position.y + this.catHeight);
        context.scale(1, 0.52);
        context.strokeStyle = this.isFullyInflated ? rgba(Color.RedRGB, ringAlpha) : rgba(Color.BlackRGB, ringAlpha);
        context.lineWidth = 3;
        context.beginPath();
        context.arc(0, 0, ringRadius, 0, TWO_PI);
        context.stroke();
      });
    }

    this.shadow.render(context);
    this.body.render(context);
    this.tail.render(context);

    drawHead(
      context,
      this.position.x + this.headOscillationX,
      this.position.y - this.z + this.headOffsetY,
      this.radius,
      this.debugDraw,
      this.isFullyInflated,
      this.isDragging,
    );

    if (this.isDragging) {
      const predictedPoints = this.calculatePredictiveTrajectory(this.curPointerPos);
      if (predictedPoints.length > 2) {
        // Warm terracotta dotted trajectory arc
        context.strokeStyle = rgba(Color.SkyBlue, 0.78);
        context.lineWidth = 3;
        context.lineCap = "round";
        context.setLineDash([7, 7]);
        context.beginPath();

        for (let i = 0; i < predictedPoints.length; i++) {
          const point = predictedPoints[i];
          if (point.type !== "bounce" && point.type !== "ground") {
            if (i === 0) {
              context.moveTo(point.x, point.y);
            } else {
              context.lineTo(point.x, point.y);
            }
          }
        }
        context.stroke();
        context.setLineDash([]);

        // Crisp landing bullseye reticle on ground
        for (const point of predictedPoints) {
          if (point.type === "ground") {
            wrapContext(context, () => {
              context.translate(point.x, point.y);
              context.scale(1, 0.52);

              context.strokeStyle = rgba(Color.SkyBlue, 0.85);
              context.lineWidth = 2.5;
              context.beginPath();
              context.arc(0, 0, 18, 0, TWO_PI);
              context.stroke();

              context.fillStyle = rgba(Color.SkyBlue, 0.25);
              context.beginPath();
              context.arc(0, 0, 18, 0, TWO_PI);
              context.fill();

              context.fillStyle = Color.Terracotta;
              context.beginPath();
              context.arc(0, 0, 5, 0, TWO_PI);
              context.fill();
            });
            break;
          }
        }
      }
    }
  }

  startDrag(x: number, y: number): void {
    if (!this.isFlying) {
      if (!this.silent) playSound(Sound.Stretching);
      this.isDragging = true;
      this.dragStartPos.set(x, y);
      this.headOffsetY = 0;
      this.headOscillationX = 0;
      this.oscillationTime = 0;
    }
  }

  updateDrag(x: number, y: number): void {
    if (this.isDragging && !this.isFlying) {
      const dragVector = vecSub(new Vector2D(x, y), this.dragStartPos);
      const dragDistance = dragVector.mag();

      const shadowY = this.position.y + this.catHeight + this.z;
      const headBottomY = this.position.y + this.radius - this.z;
      this.maxHeadOffset = max(0, shadowY - headBottomY);

      const dragRatio = min(dragDistance / this.maxDragDistance, 1);
      this.headOffsetY = dragRatio * this.maxHeadOffset;
    }
  }

  launch(x: number, y: number): boolean {
    if (this.isDragging && !this.isFlying && this.currentStamina > 0) {
      this.isDragging = false;
      this.headOffsetY = 0;
      this.headOscillationX = 0;
      this.oscillationTime = 0;

      const rawDragVector = vecSub(this.dragStartPos, new Vector2D(x, y));
      const dragMagnitude = rawDragVector.mag();

      // Ignore tiny accidental clicks (e.g., first tap of a double-tap purge!)
      if (dragMagnitude < 12) {
        return false;
      }

      const baseStaminaCost = dragMagnitude * 0.025;
      const inflationStaminaMultiplier = 1 + this.inflationLevel * 0.1;
      const staminaCost = min(baseStaminaCost * inflationStaminaMultiplier, this.currentStamina);
      const newStamina = max(0, this.currentStamina - staminaCost);

      this.currentStamina = newStamina;
      this.staminaChangeSignal.set(newStamina);

      if (this.currentStamina <= 0) {
        this.shouldTriggerGameOverAfterLanding = true;
      }

      const effectiveMagnitude = min(dragMagnitude, this.maxDragDistance);
      const effectivePower = min(LAUNCH_POWER, MAX_LAUNCH_POWER);
      const powerScale = (effectivePower / MASS) * (effectiveMagnitude / max(dragMagnitude, 1));
      const inflationJumpMultiplier = this.getInflationJumpMultiplier();

      this.velocity = vecMult(rawDragVector, powerScale * inflationJumpMultiplier);
      this.velocityZ = effectiveMagnitude * effectivePower * JUMP_HEIGHT_MULT * inflationJumpMultiplier;

      this.isFlying = true;
      this.bounceCount = 0;
      return true;
    }
    this.isDragging = false;
    return false;
  }

  tick(dt: number): void {
    this.pulseTime += dt;

    if (this._isDeflating) {
      this.deflationStartTime += dt;
      const progress = min(this.deflationStartTime / 800, 1);
      const easedProgress = easeInOut(progress);

      this.inflationLevel =
        this.deflationStartValue + (this.deflationTargetValue - this.deflationStartValue) * easedProgress;

      if (progress >= 1) {
        this._isDeflating = false;
        this.inflationLevel = this.deflationTargetValue;
      }
    }

    if (this.purgeProtectionTime > 0) {
      this.purgeProtectionTime -= dt;
      if (this.purgeProtectionTime < 0) {
        this.purgeProtectionTime = 0;
      }
    }

    if (this.isDragging && !this.isFlying) {
      this.oscillationTime += dt;
      const oscillationIntensity = this.headOffsetY / max(this.maxHeadOffset, 1);
      this.headOscillationX = sin(this.oscillationTime * 3 * 0.001 * TWO_PI) * 2 * oscillationIntensity;
    }

    if (this.isFlying) {
      this.position.add(this.velocity);
      this.z += this.velocityZ;
      this.velocityZ -= GRAVITY;

      const dampingZone = 100;
      const dampingStrength = 0.95;
      const dampingRange = 0.05;

      [this.position.x, this.velocity.x] = this.applyEdgeDamping(
        this.position.x,
        this.velocity.x,
        this.radius,
        this.screenWidth - this.radius,
        dampingZone,
        dampingStrength,
        dampingRange,
      );
      [this.position.y, this.velocity.y] = this.applyEdgeDamping(
        this.position.y,
        this.velocity.y,
        this.radius + this.z,
        this.screenHeight - this.radius,
        dampingZone,
        dampingStrength,
        dampingRange,
      );

      if (this.z <= 0) {
        this.z = 0;

        if (this.bounceCount < MAX_BOUNCES && abs(this.velocityZ) > 0.5) {
          if (!this.silent) playSound(Sound.Landing);
          this.landingSignal.set({ x: this.position.x, y: this.getFloorLevel() });
          this.velocityZ = -this.velocityZ * BOUNCE_DAMPING;
          this.velocity.mult(BOUNCE_DAMPING);
          this.bounceCount++;
        } else {
          this.isFlying = false;
          this.velocity.mult(0);
          this.velocityZ = 0;
          this.flightEndedSignal.set(true);

          if (this.shouldTriggerGameOverAfterLanding) {
            this.shouldTriggerGameOverAfterLanding = false;
            this.staminaEmptySignal.set(true);
          }
        }
      }
    }

    const groundLevel = min(this.position.y + this.catHeight, this.screenHeight);

    if (this.baseBodyArea > 0) {
      const inflationMultiplier = 1 + (this.inflationLevel / MAX_INFRACTION_LEVEL) * 0.5;
      this.body.area = this.baseBodyArea * inflationMultiplier;
    }

    this.body.tick(
      {
        position: { x: this.position.x, y: this.position.y - this.z },
        radius: this.radius,
      },
      this.screenWidth,
      groundLevel,
    );

    const bodyCenter = this.body.getCenterOfMass();
    const deltaX = this.position.x - bodyCenter.x;
    const deltaY = this.position.y - bodyCenter.y;
    const maxDistance = this.radius * 2;

    if (deltaX * deltaX + deltaY * deltaY > maxDistance * maxDistance) {
      const catMovementX = this.velocity.x;
      const catMovementY = this.velocity.y;
      for (const point of this.body.points) {
        point.pos.x += catMovementX;
        point.pos.y += catMovementY;
        point.prevPos.x += catMovementX;
        point.prevPos.y += catMovementY;
      }
    }

    this.tail.tick();
  }

  private applyEdgeDamping(
    position: number,
    velocity: number,
    minBound: number,
    maxBound: number,
    dampingZone: number,
    dampingStrength: number,
    dampingRange: number,
  ): [number, number] {
    const distance = position - minBound;
    if (distance <= 0) return [minBound, max(0, velocity)];
    if (distance <= dampingZone && velocity < 0) {
      return [position, velocity * (dampingStrength + dampingRange * (distance / dampingZone))];
    }

    const distanceFromMax = maxBound - position;
    if (distanceFromMax <= 0) return [maxBound, min(0, velocity)];
    if (distanceFromMax <= dampingZone && velocity > 0) {
      return [position, velocity * (dampingStrength + dampingRange * (distanceFromMax / dampingZone))];
    }

    return [position, velocity];
  }

  isPressed(v: Vector2D): boolean {
    const hitRadius = this.radius * 2.5 + this.inflationLevel * 1.4;
    return vecDist(this.position, v) <= hitRadius || this.body.isPointInside(v.x, v.y);
  }

  private calculatePredictiveTrajectory(
    launchPos: Point2D,
  ): Array<{ x: number; y: number; z: number; type: "normal" | "bounce" | "ground" }> {
    const rawDragVector = vecSub(this.dragStartPos, new Vector2D(launchPos.x, launchPos.y));
    const dragMagnitude = rawDragVector.mag();
    if (dragMagnitude < 12) return [];

    const effectiveMagnitude = min(dragMagnitude, this.maxDragDistance);
    const effectivePower = min(LAUNCH_POWER, MAX_LAUNCH_POWER);
    const powerScale = (effectivePower / MASS) * (effectiveMagnitude / max(dragMagnitude, 1));
    const inflationJumpMultiplier = this.getInflationJumpMultiplier();

    let simX = this.position.x;
    let simY = this.position.y;
    let simZ = this.z;
    let simVelX = rawDragVector.x * powerScale * inflationJumpMultiplier;
    let simVelY = rawDragVector.y * powerScale * inflationJumpMultiplier;
    let simVelZ = effectiveMagnitude * effectivePower * JUMP_HEIGHT_MULT * inflationJumpMultiplier;

    const points: Array<{ x: number; y: number; z: number; type: "normal" | "bounce" | "ground" }> = [];
    const dampingZone = 100;
    const dampingStrength = 0.95;
    const dampingRange = 0.05;

    for (let step = 0; step < PREDICTIVE_STEPS; step++) {
      simX += simVelX * PREDICTIVE_STEP_SIZE;
      simY += simVelY * PREDICTIVE_STEP_SIZE;
      simZ += simVelZ * PREDICTIVE_STEP_SIZE;
      simVelZ -= GRAVITY * PREDICTIVE_STEP_SIZE;

      [simX, simVelX] = this.applyEdgeDamping(
        simX,
        simVelX,
        this.radius,
        this.screenWidth - this.radius,
        dampingZone,
        dampingStrength,
        dampingRange,
      );
      [simY, simVelY] = this.applyEdgeDamping(
        simY,
        simVelY,
        this.radius + simZ,
        this.screenHeight - this.radius,
        dampingZone,
        dampingStrength,
        dampingRange,
      );

      if (simZ <= 0) {
        simZ = 0;
        points.push({ x: simX, y: simY - simZ + this.catHeight, z: simZ, type: "ground" });
        break;
      } else if (step % 3 === 0) {
        points.push({ x: simX, y: simY - simZ + this.catHeight, z: simZ, type: "normal" });
      }
    }

    return points;
  }

  restoreStaminaAndInflateFromEatingMouse(): void {
    const newStamina = min(MAX_STAMINA, this.currentStamina + 10);
    this.currentStamina = newStamina;
    this.staminaChangeSignal.set(newStamina);

    if (this.inflationLevel < MAX_INFRACTION_LEVEL) {
      this.inflationLevel = min(MAX_INFRACTION_LEVEL, this.inflationLevel + 2);
    }
  }

  restoreFullStamina(): void {
    this.currentStamina = MAX_STAMINA;
    this.staminaChangeSignal.set(MAX_STAMINA);
  }

  setInflationLevel(level: number): void {
    this.inflationLevel = max(0, min(MAX_INFRACTION_LEVEL, level));
  }

  captureDoubleClick(): boolean {
    const currentTime = Date.now();
    const timeSinceLastClick = currentTime - this.lastClickTime;
    if (timeSinceLastClick < 360) {
      this.lastClickTime = 0;
      return true;
    }
    this.lastClickTime = currentTime;
    return false;
  }

  get isFullyInflated(): boolean {
    return this.inflationLevel >= MAX_INFRACTION_LEVEL && !this._isDeflating;
  }

  startDeflation(): void {
    this._isDeflating = true;
    this.deflationStartTime = 0;
    this.deflationStartValue = this.inflationLevel;
    this.deflationTargetValue = 0;

    this.purgeProtectionTime = 550;

    const randomAngle = random() * TWO_PI;
    const purgeForce = 0.05;
    const purgeDistance = 80;

    this.velocity.x = cos(randomAngle) * purgeForce * purgeDistance;
    this.velocity.y = sin(randomAngle) * purgeForce * purgeDistance;
    this.velocityZ = purgeDistance * purgeForce * JUMP_HEIGHT_MULT * 0.5;

    this.isFlying = true;
    this.bounceCount = 0;
  }

  get isDeflating(): boolean {
    return this._isDeflating;
  }

  get isProtectedFromPoop(): boolean {
    return this.purgeProtectionTime > 0;
  }

  collidesWith(collidable: ICollidable): boolean {
    const catHeadTopY = this.position.y - this.radius;
    const catShadowCenterY = (this.position.y + this.catHeight + this.z) * 1.02;

    const catCenterX = this.position.x;
    const catCenterY = (catHeadTopY + catShadowCenterY) / 2;
    const catRadius = abs(catShadowCenterY - catHeadTopY) / 2;

    const dx = collidable.position.x - catCenterX;
    const dy = collidable.position.y - catCenterY;
    const distanceSquared = dx * dx + dy * dy;
    const radiusSum = catRadius + collidable.size;

    return distanceSquared <= radiusSum * radiusSum;
  }

  reduceStamina(): void {
    const newStamina = max(0, this.currentStamina - 15);
    this.currentStamina = newStamina;
    this.staminaChangeSignal.set(newStamina);

    if (this.currentStamina <= 0) {
      this.shouldTriggerGameOverAfterLanding = true;
    }
  }

  private getInflationJumpMultiplier(): number {
    return max(0.2, 1 - this.inflationLevel * 0.05);
  }

  destroy(): void {
    this.staminaEmptySignal.clear();
    this.staminaChangeSignal.clear();
    this.landingSignal.clear();
    this.flightEndedSignal.clear();
  }
}
