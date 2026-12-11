import { BaseScreen } from "../base-screen";
import { playMusic } from "../core/audio/sound";
import { Event } from "../core/event";
import { IGame } from "../game";
import { saveBestRun, viewport } from "../registry";
import { GameOverlay } from "../ui/overlay";
import { GameScene } from "./game/game-scene";
import { StartScreen } from "./start-screen";

export class GameScreen extends BaseScreen {
  private gameScene: GameScene;
  private overlay: GameOverlay;
  private isPaused = false;

  constructor(game: IGame) {
    super(game);

    this.gameScene = new GameScene(viewport.w, viewport.h);

    this.overlay = new GameOverlay({
      onPauseToggle: () => {
        if (this.overlay.hasOpenModal) {
          this.resume();
        } else {
          this.pause();
        }
      },
      onResume: () => this.resume(),
      onRestart: () => game.changeScreen(GameScreen),
      onMainMenu: () => game.changeScreen(StartScreen),
      onContinueWave: () => {
        this.overlay.hideModal();
        this.isPaused = false;
        this.gameScene.spawnNewWaveMice();
      },
      onPurgeKey: () => {
        if (!this.isPaused && !this.overlay.hasOpenModal) {
          this.gameScene.triggerPurge();
        }
      },
    });

    this.gameScene.gameOverSignal.subscribe((payload) => {
      if (!payload) return;
      this.isPaused = true;
      const { best, isNewRecord } = saveBestRun(payload.score, payload.miceEaten, payload.wave);
      this.overlay.showGameOver(payload, best, isNewRecord);
    });

    this.gameScene.nextWaveSignal.subscribe((payload) => {
      if (!payload) return;
      this.isPaused = true;
      saveBestRun(payload.score, payload.miceEaten, payload.wave);
      this.overlay.showNextWave(payload);
    });

    this.add(this.gameScene);

    playMusic();
  }

  private pause(): void {
    if (this.overlay.hasOpenModal) return;
    this.isPaused = true;
    this.overlay.showPause();
  }

  private resume(): void {
    this.isPaused = false;
    this.overlay.hideModal();
  }

  override tick(dt: number): void {
    const clampedDt = Math.min(dt, 50);
    if (!this.isPaused && !this.overlay.hasOpenModal) {
      super.tick(clampedDt);
    }
    this.overlay.update(this.gameScene.getHudSnapshot(), clampedDt);
  }

  override emitEvent(event: Event): void {
    if (this.isPaused || this.overlay.hasOpenModal) {
      return;
    }
    super.emitEvent(event);
  }

  override doResize(): void {
    this.gameScene.setSize(viewport.w, viewport.h);
  }

  override destroy(): void {
    this.gameScene.destroy();
    this.overlay.destroy();
  }
}
