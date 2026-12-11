import { playSound, Sound } from "../../core/audio/sound";
import { DisplayObject, IRenderable, ITickable } from "../../core/display";
import { Event, GamePointerEvent, PointerEventType } from "../../core/event";
import { Point2D } from "../../core/geom";
import { signal } from "../../core/signal";
import { Vehicle } from "../../core/vehicle";
import { Color, reportOwaScore, resetOwaScoreSession, wrapContext } from "../../registry";
import { cos, max, min, random, sin, TWO_PI } from "../../system";
import { Camera } from "./camera";
import { Cat, MAX_INFRACTION_LEVEL, MAX_STAMINA } from "./cat";
import { Clover } from "./clover";
import { createGameField, GameField } from "./game-field";
import { HUD } from "./hud";
import { Poop } from "./poop";

export interface IGameController {
  currentWave: number;
}

export interface GameOverPayload {
  score: number;
  miceEaten: number;
  wave: number;
}

export interface NextWavePayload {
  wave: number;
  waveBonus: number;
  score: number;
  miceEaten: number;
}

export interface HudSnapshot {
  score: number;
  wave: number;
  miceRemaining: number;
  miceEaten: number;
  stamina: number;
  maxStamina: number;
  bellyCount: number;
  maxBelly: number;
  isFull: boolean;
  hasLaunchedOnce: boolean;
  hasEatenOnce: boolean;
  hasPurgedOnce: boolean;
}

export interface VehicleOptions {
  enemyCount: number;
  maxSpeed: number;
  maxForce: number;
  wanderRadius: number;
  wanderDistance: number;
  wanderChange: number;
  separationRadius: number;
  separationWeight: number;
  fleeRadius: number;
  fleeWeight: number;
  boundaryAvoidance: number;
  showDebug: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  color: string;
}

interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export class GameScene extends DisplayObject implements IGameController {
  readonly gameOverSignal = signal<GameOverPayload | null>(null);
  readonly nextWaveSignal = signal<NextWavePayload | null>(null);

  currentWave = 1;
  private score = 0;
  private miceEaten = 0;
  private isGameOver = false;
  private waveClearPending = false;
  private waveClearTimer: ReturnType<typeof setTimeout> | null = null;

  private pounceCatchCount = 0;
  private hasLaunchedOnce = false;
  private hasEatenOnce = false;
  private hasPurgedOnce = false;

  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private shakeTime = 0;
  private shakeIntensity = 0;

  enemyOptions: VehicleOptions = {
    enemyCount: 20,
    maxSpeed: 2,
    maxForce: 0.05,
    wanderRadius: 25,
    wanderDistance: 80,
    wanderChange: 0.3,
    separationRadius: 25,
    separationWeight: 1.5,
    fleeRadius: 150,
    fleeWeight: 4.0,
    boundaryAvoidance: 50,
    showDebug: false,
  };

  private gameField: GameField;
  cat: Cat;
  private clover: Clover | null = null;
  poops: Poop[] = [];
  enemies: Vehicle[] = [];
  private hud: HUD;

  camera: Camera;
  private isPointerDown = false;

  constructor(width: number, height: number) {
    super(width, height);
    resetOwaScoreSession();

    this.gameField = createGameField(1600, 1200, 200);
    this.cat = new Cat(30, this.gameField.width, this.gameField.height);
    this.cat.showOnboardingRing = true;

    this.cat.staminaEmptySignal.subscribeOnce(() => {
      if (this.isGameOver) return;
      this.isGameOver = true;
      reportOwaScore(this.score, "game-over");
      this.gameOverSignal.set({
        score: this.score,
        miceEaten: this.miceEaten,
        wave: this.currentWave,
      });
    });

    this.cat.landingSignal.subscribe((pt) => {
      if (!pt) return;
      this.spawnParticles(pt.x, pt.y, 7, "#cfc6b4", 1.8, 3.2, 340);
    });

    this.cat.flightEndedSignal.subscribe(() => {
      this.pounceCatchCount = 0;
    });

    this.camera = new Camera(this.cat.position, this.gameField);
    this.spawnNewWaveMice();
    this.hud = new HUD(this.cat, this.enemies, () => this.clover, this.camera.position);
  }

  getHudSnapshot(): HudSnapshot {
    return {
      score: this.score,
      wave: this.currentWave,
      miceRemaining: this.enemies.length,
      miceEaten: this.miceEaten,
      stamina: this.cat.currentStamina,
      maxStamina: MAX_STAMINA,
      bellyCount: Math.round(this.cat.inflationLevel / 2),
      maxBelly: MAX_INFRACTION_LEVEL / 2,
      isFull: this.cat.isFullyInflated,
      hasLaunchedOnce: this.hasLaunchedOnce,
      hasEatenOnce: this.hasEatenOnce,
      hasPurgedOnce: this.hasPurgedOnce,
    };
  }

  triggerPurge(): boolean {
    if (this.isGameOver || !this.cat.isFullyInflated || this.cat.isDeflating) return false;
    this.cat.startDeflation();
    const px = this.cat.position.x;
    const py = this.cat.getFloorLevel();
    this.poops.push(new Poop(px, py, 15 + random() * 9, this.camera.position));
    playSound(Sound.Poop);
    this.hasPurgedOnce = true;
    this.spawnParticles(px, py, 10, "#8f653f", 2.4, 4.2, 460);
    this.spawnCallout(px, this.cat.position.y - 36, "PURGED!", Color.Terracotta);
    return true;
  }

  private spawnParticles(
    x: number,
    y: number,
    count: number,
    color: string,
    speed: number,
    radius: number,
    maxLife: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const a = random() * TWO_PI;
      const spd = speed * (0.45 + random() * 0.85);
      this.particles.push({
        x,
        y,
        vx: cos(a) * spd,
        vy: sin(a) * spd,
        radius: radius * (0.65 + random() * 0.6),
        life: 0,
        maxLife: maxLife * (0.7 + random() * 0.5),
        color,
      });
    }
  }

  private spawnCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({
      x,
      y,
      text,
      color,
      life: 0,
      maxLife: 880,
    });
  }

  private triggerShake(intensity: number, duration: number): void {
    this.shakeIntensity = max(this.shakeIntensity, intensity);
    this.shakeTime = max(this.shakeTime, duration);
  }

  *allTickables(): IterableIterator<ITickable> {
    yield this.cat;
    yield this.camera;
    if (this.clover) yield this.clover;
    yield* this.poops;
    yield* this.enemies;
    yield this.hud;
  }

  tick(dt: number): void {
    if (this.isGameOver) return;

    this.cat.showOnboardingRing = !this.hasLaunchedOnce;

    for (const tickable of this.allTickables()) {
      tickable.tick(dt);
    }

    // Update particles & floating callouts
    const dtScale = dt / 16.67;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dtScale;
      p.y += p.vy * dtScale;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const cItem = this.callouts[i];
      cItem.life += dt;
      cItem.y -= 0.65 * dtScale;
      if (cItem.life >= cItem.maxLife) {
        this.callouts.splice(i, 1);
      }
    }

    if (this.shakeTime > 0) {
      this.shakeTime = max(0, this.shakeTime - dt);
      if (this.shakeTime === 0) this.shakeIntensity = 0;
    }

    if (this.cat.z > 5) return;

    if (this.clover) {
      if (this.clover.isActive && !this.clover.collectedThisWave && this.cat.collidesWith(this.clover)) {
        const cx = this.clover.position.x;
        const cy = this.clover.position.y;
        this.clover.collect();
        this.cat.restoreFullStamina();
        this.score += 150;
        reportOwaScore(this.score, `wave-${this.currentWave}`);
        playSound(Sound.ReleaseWobble);
        this.spawnParticles(cx, cy, 14, Color.CloverLeaf, 3.0, 4.0, 520);
        this.spawnCallout(cx, cy - 22, "FULL STAMINA! +150", Color.CloverLeaf);
      }
    }

    for (let i = this.poops.length - 1; i >= 0; i--) {
      const poop = this.poops[i];
      if (!this.cat.isProtectedFromPoop && this.cat.collidesWith(poop)) {
        const px = poop.position.x;
        const py = poop.position.y;
        this.poops.splice(i, 1);
        this.cat.reduceStamina();
        playSound(Sound.Poop);
        this.triggerShake(6, 220);
        this.spawnParticles(px, py, 10, Color.Brown, 2.8, 3.8, 420);
        this.spawnCallout(px, py - 24, "-15 STAMINA", Color.Tomato);
      }
    }

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (!this.cat.isFullyInflated && this.cat.collidesWith(enemy)) {
        const ex = enemy.position.x;
        const ey = enemy.position.y;
        this.enemies.splice(i, 1);
        this.cat.restoreStaminaAndInflateFromEatingMouse();
        playSound(Sound.Smacking);

        this.hasEatenOnce = true;
        this.miceEaten++;
        this.pounceCatchCount++;

        const comboBonus = this.pounceCatchCount > 1 ? (this.pounceCatchCount - 1) * 50 : 0;
        const gained = 100 + comboBonus;
        this.score += gained;
        reportOwaScore(this.score, `wave-${this.currentWave}`);

        this.spawnParticles(ex, ey, 11, "#72685f", 2.8, 3.6, 420);
        this.spawnParticles(ex, ey, 5, Color.Terracotta, 2.2, 2.8, 360);

        if (this.pounceCatchCount >= 3) {
          this.spawnCallout(ex, ey - 26, `TRIPLE POUNCE! +${gained}`, Color.Terracotta);
        } else if (this.pounceCatchCount === 2) {
          this.spawnCallout(ex, ey - 24, `DOUBLE POUNCE! +${gained}`, Color.Terracotta);
        } else {
          this.spawnCallout(ex, ey - 20, `+${gained}`, Color.Black);
        }

        if (this.enemies.length === 0 && !this.waveClearPending) {
          this.waveClearPending = true;
          this.waveClearTimer = setTimeout(() => {
            this.waveClearPending = false;
            const waveBonus = 250 * this.currentWave;
            this.score += waveBonus;
            this.currentWave++;

            this.enemyOptions.fleeRadius += 45;
            this.enemyOptions.fleeWeight += 0.9;
            this.enemyOptions.maxSpeed = min(3.4, this.enemyOptions.maxSpeed + 0.18);

            this.cat.restoreFullStamina();
            reportOwaScore(this.score, `wave-${this.currentWave}`);

            this.nextWaveSignal.set({
              wave: this.currentWave,
              waveBonus,
              score: this.score,
              miceEaten: this.miceEaten,
            });
          }, 160);
        }
      }
    }
  }

  *allRenderables(): IterableIterator<IRenderable> {
    yield this.gameField;
    if (this.clover) yield this.clover;
    yield* this.poops;
    yield* this.enemies;
    yield this.cat;
  }

  render(context: CanvasRenderingContext2D): void {
    const shakeX = this.shakeTime > 0 ? (random() - 0.5) * 2 * this.shakeIntensity : 0;
    const shakeY = this.shakeTime > 0 ? (random() - 0.5) * 2 * this.shakeIntensity : 0;

    wrapContext(context, () => {
      context.translate(-this.camera.position.x + shakeX, -this.camera.position.y + shakeY);
      for (const renderable of this.allRenderables()) {
        renderable.render(context);
      }

      // Render world particles
      for (const p of this.particles) {
        const t = 1 - p.life / p.maxLife;
        context.globalAlpha = max(0, t);
        context.fillStyle = p.color;
        context.beginPath();
        context.arc(p.x, p.y, p.radius * (0.4 + t * 0.6), 0, TWO_PI);
        context.fill();
      }
      context.globalAlpha = 1;

      // Render floating callouts
      for (const cItem of this.callouts) {
        const progress = cItem.life / cItem.maxLife;
        const alpha = progress < 0.7 ? 1 : max(0, 1 - (progress - 0.7) / 0.3);
        context.globalAlpha = alpha;
        context.font = '700 14px "JetBrains Mono", monospace';
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.lineWidth = 3.5;
        context.strokeStyle = Color.White;
        context.strokeText(cItem.text, cItem.x, cItem.y);
        context.fillStyle = cItem.color;
        context.fillText(cItem.text, cItem.x, cItem.y);
      }
      context.globalAlpha = 1;
    });

    this.hud.render(context);
  }

  spawnNewWaveMice(): void {
    this.enemies.length = 0;
    const pad = 70;
    for (let i = 0; i < this.enemyOptions.enemyCount; i++) {
      this.enemies.push(
        new Vehicle(
          pad + random() * (this.gameField.width - pad * 2),
          pad + random() * (this.gameField.height - pad * 2),
          { ...this.enemyOptions },
          this.enemies,
          this.cat.position,
          this.gameField,
          this.enemyOptions,
          this.camera.position,
        ),
      );
    }

    this.clover = new Clover(this.gameField, this.camera.position);
  }

  protected handleEvent(event: Event): void {
    if (this.isGameOver) return;

    if (event instanceof GamePointerEvent) {
      switch (event.type) {
        case PointerEventType.PointerMove:
          this.onPointerMove({ x: event.pointerX, y: event.pointerY });
          break;

        case PointerEventType.PointerDown:
          this.onPointerDown({ x: event.pointerX, y: event.pointerY });
          break;

        case PointerEventType.PointerUp:
        case PointerEventType.PointerLeave:
          this.onPointerUp({ x: event.pointerX, y: event.pointerY });
          break;
      }
    }
  }

  private onPointerDown(point: Point2D): void {
    const worldPos = this.camera.screenToWorld(point.x, point.y);
    const { cat } = this;
    if (cat.isPressed(worldPos)) {
      if (cat.isFullyInflated && cat.captureDoubleClick()) {
        this.triggerPurge();
        return;
      }
      if (!cat.isDeflating) {
        this.isPointerDown = true;
        cat.startDrag(worldPos.x, worldPos.y);
        c.style.cursor = "grabbing";
      }
    }
  }

  private onPointerUp(point: Point2D): void {
    if (this.isPointerDown) {
      this.isPointerDown = false;
      c.style.cursor = "default";
      if (this.cat.isDragging) {
        const worldPos = this.camera.screenToWorld(point.x, point.y);
        const launched = this.cat.launch(worldPos.x, worldPos.y);
        if (launched) {
          this.hasLaunchedOnce = true;
          this.pounceCatchCount = 0;
          playSound(Sound.ReleaseWobble);
        }
      }
    }
  }

  private onPointerMove(point: Point2D): void {
    const worldPos = this.camera.screenToWorld(point.x, point.y);
    this.cat.curPointerPos = { x: worldPos.x, y: worldPos.y };

    if (this.isPointerDown && this.cat.isDragging) {
      this.cat.updateDrag(worldPos.x, worldPos.y);
      c.style.cursor = "grabbing";
    } else if (!this.cat.inFlight && this.cat.isPressed(worldPos)) {
      c.style.cursor = "grab";
    } else {
      c.style.cursor = "default";
    }
  }

  destroy(): void {
    if (this.waveClearTimer) {
      clearTimeout(this.waveClearTimer);
      this.waveClearTimer = null;
    }
    this.cat.destroy();
    this.gameOverSignal.clear();
    this.nextWaveSignal.clear();
  }
}
