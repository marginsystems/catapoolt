import { BaseScreen } from "../base-screen";
import { stopMusic } from "../core/audio/sound";
import { Vehicle } from "../core/vehicle";
import { IGame } from "../game";
import { viewport, wrapContext } from "../registry";
import { cos, random, sin, TWO_PI } from "../system";
import { TitleOverlay } from "../ui/overlay";
import { GameScreen } from "./game-screen";
import { Cat } from "./game/cat";
import { Clover } from "./game/clover";
import { createGameField, GameField } from "./game/game-field";
import { VehicleOptions } from "./game/game-scene";

export class StartScreen extends BaseScreen {
  private overlay: TitleOverlay;
  private field: GameField;
  private demoCat: Cat;
  private demoMice: Vehicle[] = [];
  private demoClover: Clover;
  private camPos = { x: 0, y: 0 };
  private anchorX = 1120;
  private anchorY = 620;
  private hopTimer = 2100;

  private demoOptions: VehicleOptions = {
    enemyCount: 14,
    maxSpeed: 1.8,
    maxForce: 0.05,
    wanderRadius: 24,
    wanderDistance: 72,
    wanderChange: 0.28,
    separationRadius: 28,
    separationWeight: 1.5,
    fleeRadius: 140,
    fleeWeight: 3.4,
    boundaryAvoidance: 80,
    showDebug: false,
  };

  constructor(game: IGame) {
    super(game);

    stopMusic();

    // Expansive courtyard so the sunlit meadow fills every desktop & embed viewport cleanly
    this.field = createGameField(2200, 1400, 260);
    this.demoCat = new Cat(30, this.field.width, this.field.height, this.anchorX, this.anchorY);
    this.demoCat.silent = true;

    this.demoClover = new Clover(this.field, this.camPos);
    this.demoClover.position = { x: this.anchorX + 145, y: this.anchorY - 125 };

    for (let i = 0; i < this.demoOptions.enemyCount; i++) {
      const a = (i / this.demoOptions.enemyCount) * TWO_PI + random() * 0.4;
      const r = 135 + random() * 145;
      this.demoMice.push(
        new Vehicle(
          this.anchorX + cos(a) * r,
          this.anchorY + sin(a) * r,
          { ...this.demoOptions },
          this.demoMice,
          this.demoCat.position,
          this.field,
          this.demoOptions,
          this.camPos,
        ),
      );
    }

    this.overlay = new TitleOverlay({
      onPlay: () => {
        game.changeScreen(GameScreen);
      },
    });
  }

  override doResize(): void {
    // Place the live cat showcase cleanly in the right open stage (~74% across)
    this.camPos.x = this.anchorX - viewport.w * 0.74;
    this.camPos.y = this.anchorY - viewport.h * 0.51;
  }

  override doUpdate(dt: number): void {
    this.demoCat.tick(dt);
    for (const m of this.demoMice) {
      m.tick(dt);
      // Gently keep showcase mice orbiting the right stage so they don't wander far off-screen
      const dx = this.anchorX - m.position.x;
      const dy = this.anchorY - m.position.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 310) {
        m.velocity.x += (dx / dist) * 0.08;
        m.velocity.y += (dy / dist) * 0.08;
      }
    }

    // Playful gentle hops tightly around the right-side showcase anchor
    this.hopTimer -= dt;
    if (this.hopTimer <= 0 && !this.demoCat.inFlight) {
      this.hopTimer = 2500 + random() * 1200;
      const dx = this.anchorX - this.demoCat.position.x;
      const dy = this.anchorY - this.demoCat.position.y;
      const distFromAnchor = Math.hypot(dx, dy);
      const angle = distFromAnchor > 55 ? Math.atan2(dy, dx) : (random() - 0.5) * 1.4;
      const pull = 55 + random() * 32;
      this.demoCat.startDrag(this.demoCat.position.x, this.demoCat.position.y);
      this.demoCat.launch(this.demoCat.position.x - cos(angle) * pull, this.demoCat.position.y - sin(angle) * pull);
      this.demoCat.restoreFullStamina();
    }
  }

  override render(context: CanvasRenderingContext2D): void {
    super.render(context);
    wrapContext(context, () => {
      context.translate(-this.camPos.x, -this.camPos.y);
      this.field.render(context);
      this.demoClover.render(context);
      for (const m of this.demoMice) {
        m.render(context);
      }
      this.demoCat.render(context);
    });
  }

  override destroy(): void {
    this.demoCat.destroy();
    this.overlay.destroy();
  }
}
