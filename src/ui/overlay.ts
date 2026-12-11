import { isMuted, onMuteChange, playSound, Sound, toggleMute, unlockAudio } from "../core/audio/sound";
import { BestRun, loadBestRun } from "../registry";
import { GameOverPayload, HudSnapshot, NextWavePayload } from "../screens/game/game-scene";

const getRoot = (): HTMLElement => {
  const el = document.getElementById("ui-root");
  if (!el) throw new Error("Missing #ui-root");
  return el;
};

const iconSoundOn = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/></svg>`;
const iconSoundOff = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>`;
const iconPause = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><line x1="8" y1="5" x2="8" y2="19"/><line x1="16" y1="5" x2="16" y2="19"/></svg>`;
const iconFullscreen = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;

const toggleFullscreen = (): void => {
  try {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  } catch {
    // Ignore unsupported fullscreen environments
  }
};

export interface TitleUiCallbacks {
  onPlay: () => void;
}

export class TitleOverlay {
  private unsubMute: (() => void) | null = null;
  private modalHost: HTMLElement | null = null;
  private keyHandler: (e: KeyboardEvent) => void;

  constructor(private callbacks: TitleUiCallbacks) {
    const root = getRoot();
    const best = loadBestRun();

    root.innerHTML = `
      <div class="cp-title-screen">
        <div class="cp-title-top">
          <button class="cp-icon-btn" id="cp-title-mute" type="button" title="Toggle sound (M)" aria-label="Toggle sound">
            ${isMuted() ? iconSoundOff : iconSoundOn}
            <span>${isMuted() ? "Muted" : "Sound"}</span>
          </button>
          <button class="cp-icon-btn" id="cp-title-fs" type="button" title="Fullscreen" aria-label="Toggle fullscreen">
            ${iconFullscreen}
          </button>
        </div>

        <div class="cp-title-main">
          <div class="cp-eyebrow">Slingshot Physics Arcade</div>
          <h1 class="cp-wordmark">CATAPOOLT<span class="cp-wordmark-dot" aria-hidden="true"></span></h1>
          <p class="cp-tagline">
            Fling a squishy black cat across the sunlit courtyard. Pounce on fleeing mice, manage your belly, and survive escalating waves.
          </p>

          <div class="cp-rules-list" aria-label="How to play">
            <div class="cp-rule-row">
              <span class="cp-rule-num">01</span>
              <span class="cp-rule-text"><strong>Pull &amp; launch:</strong> drag back on the cat and release to pounce on mice (+10 stamina).</span>
            </div>
            <div class="cp-rule-row">
              <span class="cp-rule-num">02</span>
              <span class="cp-rule-text"><strong>Double-tap to purge:</strong> after 5 mice your belly is full. Double-tap the cat (or press Space) to deflate — and dodge the pile.</span>
            </div>
            <div class="cp-rule-row">
              <span class="cp-rule-num">03</span>
              <span class="cp-rule-text"><strong>Grab the clover:</strong> catch the fading green clover each wave for an instant full stamina refill.</span>
            </div>
          </div>

          <div class="cp-title-actions">
            <button class="cp-btn cp-btn-primary" id="cp-play-btn" type="button">Play Now</button>
            ${
              best.score > 0
                ? `<div class="cp-best-readout">
                    <span class="cp-best-label">Best Run</span>
                    <span class="cp-best-value">${best.score.toLocaleString()} pts · ${best.mice} mice</span>
                  </div>`
                : `<div class="cp-best-readout">
                    <span class="cp-best-label">Controls</span>
                    <span class="cp-best-value">Drag Cat · 2× Tap Purge</span>
                  </div>`
            }
          </div>
        </div>

        <div class="cp-title-footer">
          <span>By Gleb V. · Art by Alisa A. · Sound by Katie S.</span>
          <div class="cp-footer-links">
            <button class="cp-link-btn" id="cp-scores-link" type="button">Best Run</button>
            <button class="cp-link-btn" id="cp-credits-link" type="button">Credits</button>
            <span>v${import.meta.env.PACKAGE_VERSION || "2.0.0"}</span>
          </div>
        </div>
      </div>
      <div id="cp-title-modal-host"></div>
    `;

    this.modalHost = document.getElementById("cp-title-modal-host");

    const playBtn = document.getElementById("cp-play-btn");
    playBtn?.addEventListener("click", () => {
      unlockAudio();
      playSound(Sound.Beep);
      this.callbacks.onPlay();
    });

    const muteBtn = document.getElementById("cp-title-mute");
    const syncMute = (muted: boolean) => {
      if (!muteBtn) return;
      muteBtn.innerHTML = `${muted ? iconSoundOff : iconSoundOn}<span>${muted ? "Muted" : "Sound"}</span>`;
    };
    muteBtn?.addEventListener("click", () => {
      unlockAudio();
      const muted = toggleMute();
      syncMute(muted);
      if (!muted) playSound(Sound.Beep);
    });
    this.unsubMute = onMuteChange(syncMute);

    document.getElementById("cp-title-fs")?.addEventListener("click", toggleFullscreen);

    document.getElementById("cp-scores-link")?.addEventListener("click", () => {
      unlockAudio();
      playSound(Sound.Beep);
      this.showScoresModal(loadBestRun());
    });

    document.getElementById("cp-credits-link")?.addEventListener("click", () => {
      unlockAudio();
      playSound(Sound.Beep);
      this.showCreditsModal();
    });

    this.keyHandler = (e: KeyboardEvent) => {
      if (this.modalHost && this.modalHost.innerHTML !== "") {
        if (e.key === "Escape" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.closeModal();
        }
        return;
      }
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        unlockAudio();
        playSound(Sound.Beep);
        this.callbacks.onPlay();
      } else if (e.key.toLowerCase() === "m") {
        e.preventDefault();
        unlockAudio();
        syncMute(toggleMute());
      }
    };
    window.addEventListener("keydown", this.keyHandler);
  }

  private closeModal(): void {
    if (this.modalHost) this.modalHost.innerHTML = "";
  }

  private showScoresModal(best: BestRun): void {
    if (!this.modalHost) return;
    this.modalHost.innerHTML = `
      <div class="cp-modal-backdrop" id="cp-modal-bg">
        <div class="cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-m-title">
          <div class="cp-modal-kicker">Personal Record</div>
          <h2 class="cp-modal-title" id="cp-m-title">Best Run</h2>
          ${
            best.score > 0
              ? `<div class="cp-modal-metrics">
                  <div class="cp-metric">
                    <span class="cp-metric-label">Score</span>
                    <span class="cp-metric-value is-accent">${best.score.toLocaleString()}</span>
                  </div>
                  <div class="cp-metric">
                    <span class="cp-metric-label">Mice</span>
                    <span class="cp-metric-value">${best.mice}</span>
                  </div>
                  <div class="cp-metric">
                    <span class="cp-metric-label">Wave</span>
                    <span class="cp-metric-value">${best.wave}</span>
                  </div>
                </div>`
              : `<p class="cp-modal-desc">No completed runs yet. Launch the cat into the courtyard to set your first record.</p>`
          }
          <div class="cp-modal-actions">
            <button class="cp-btn cp-btn-primary" id="cp-m-play" type="button">Play Now</button>
            <button class="cp-btn" id="cp-m-close" type="button">Close</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("cp-m-close")?.addEventListener("click", () => this.closeModal());
    document.getElementById("cp-modal-bg")?.addEventListener("click", (e) => {
      if ((e.target as HTMLElement)?.id === "cp-modal-bg") this.closeModal();
    });
    document.getElementById("cp-m-play")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onPlay();
    });
  }

  private showCreditsModal(): void {
    if (!this.modalHost) return;
    this.modalHost.innerHTML = `
      <div class="cp-modal-backdrop" id="cp-modal-bg">
        <div class="cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-m-title">
          <div class="cp-modal-kicker">Catapoolt</div>
          <h2 class="cp-modal-title" id="cp-m-title">Credits</h2>
          <div class="cp-credits-list">
            <div class="cp-credit-row"><span class="cp-credit-role">Development</span><span class="cp-credit-name">Gleb V.</span></div>
            <div class="cp-credit-row"><span class="cp-credit-role">Cover Art</span><span class="cp-credit-name">Alisa A.</span></div>
            <div class="cp-credit-row"><span class="cp-credit-role">Sound Design</span><span class="cp-credit-name">Katie S.</span></div>
            <div class="cp-credit-row"><span class="cp-credit-role">Arcade Edition</span><span class="cp-credit-name">Open Web Arcade</span></div>
          </div>
          <div class="cp-modal-actions">
            <button class="cp-btn cp-btn-primary" id="cp-m-close" type="button">Back</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("cp-m-close")?.addEventListener("click", () => this.closeModal());
    document.getElementById("cp-modal-bg")?.addEventListener("click", (e) => {
      if ((e.target as HTMLElement)?.id === "cp-modal-bg") this.closeModal();
    });
  }

  destroy(): void {
    window.removeEventListener("keydown", this.keyHandler);
    this.unsubMute?.();
    getRoot().innerHTML = "";
  }
}

export interface GameHudCallbacks {
  onPauseToggle: () => void;
  onResume: () => void;
  onRestart: () => void;
  onMainMenu: () => void;
  onContinueWave: () => void;
  onPurgeKey: () => void;
}

export class GameOverlay {
  private scoreEl: HTMLElement | null = null;
  private waveEl: HTMLElement | null = null;
  private miceEl: HTMLElement | null = null;
  private staminaValEl: HTMLElement | null = null;
  private staminaFillEl: HTMLElement | null = null;
  private bellyValEl: HTMLElement | null = null;
  private bellyPips: HTMLElement[] = [];
  private bannerSlotEl: HTMLElement | null = null;
  private modalHostEl: HTMLElement | null = null;

  private lastBannerKey = "";
  private displayStamina = 100;
  private activeModal: "none" | "pause" | "wave" | "gameover" = "none";
  private unsubMute: (() => void) | null = null;
  private keyHandler: (e: KeyboardEvent) => void;

  constructor(private callbacks: GameHudCallbacks) {
    const root = getRoot();
    root.innerHTML = `
      <div class="cp-hud">
        <div class="cp-hud-top">
          <div class="cp-hud-left-spacer"></div>
          <div class="cp-hud-center" aria-label="Game status">
            <div class="cp-stat">
              <span class="cp-stat-label">Score</span>
              <span class="cp-stat-value is-accent" id="cp-hud-score">0</span>
            </div>
            <div class="cp-stat">
              <span class="cp-stat-label">Wave</span>
              <span class="cp-stat-value" id="cp-hud-wave">1</span>
            </div>
            <div class="cp-stat">
              <span class="cp-stat-label">Mice</span>
              <span class="cp-stat-value" id="cp-hud-mice">20</span>
            </div>
          </div>
          <div class="cp-hud-right">
            <button class="cp-icon-btn" id="cp-hud-mute" type="button" title="Toggle sound (M)" aria-label="Toggle sound">
              ${isMuted() ? iconSoundOff : iconSoundOn}
            </button>
            <button class="cp-icon-btn" id="cp-hud-fs" type="button" title="Fullscreen" aria-label="Toggle fullscreen">
              ${iconFullscreen}
            </button>
            <button class="cp-icon-btn" id="cp-hud-pause" type="button" title="Pause (P / Esc)" aria-label="Pause game">
              ${iconPause}
            </button>
          </div>
        </div>

        <div class="cp-banner-slot" id="cp-banner-slot"></div>

        <div class="cp-hud-bottom">
          <div class="cp-meters">
            <div class="cp-stamina-wrap">
              <div class="cp-meter-head">
                <span class="cp-meter-label">Stamina</span>
                <span class="cp-meter-val" id="cp-stamina-val">100%</span>
              </div>
              <div class="cp-stamina-track">
                <div class="cp-stamina-fill" id="cp-stamina-fill"></div>
              </div>
            </div>

            <div class="cp-belly-wrap">
              <div class="cp-meter-head">
                <span class="cp-meter-label">Belly</span>
                <span class="cp-meter-val" id="cp-belly-val">0/5</span>
              </div>
              <div class="cp-belly-pips" id="cp-belly-pips">
                <span class="cp-pip"></span>
                <span class="cp-pip"></span>
                <span class="cp-pip"></span>
                <span class="cp-pip"></span>
                <span class="cp-pip"></span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div id="cp-game-modal-host"></div>
    `;

    this.scoreEl = document.getElementById("cp-hud-score");
    this.waveEl = document.getElementById("cp-hud-wave");
    this.miceEl = document.getElementById("cp-hud-mice");
    this.staminaValEl = document.getElementById("cp-stamina-val");
    this.staminaFillEl = document.getElementById("cp-stamina-fill");
    this.bellyValEl = document.getElementById("cp-belly-val");
    this.bannerSlotEl = document.getElementById("cp-banner-slot");
    this.modalHostEl = document.getElementById("cp-game-modal-host");
    this.bellyPips = Array.from(document.querySelectorAll("#cp-belly-pips .cp-pip"));

    const muteBtn = document.getElementById("cp-hud-mute");
    const syncMute = (muted: boolean) => {
      if (muteBtn) muteBtn.innerHTML = muted ? iconSoundOff : iconSoundOn;
    };
    muteBtn?.addEventListener("click", () => {
      unlockAudio();
      const muted = toggleMute();
      syncMute(muted);
      if (!muted) playSound(Sound.Beep);
    });
    this.unsubMute = onMuteChange(syncMute);

    document.getElementById("cp-hud-fs")?.addEventListener("click", toggleFullscreen);
    document.getElementById("cp-hud-pause")?.addEventListener("click", () => {
      unlockAudio();
      playSound(Sound.Beep);
      this.callbacks.onPauseToggle();
    });

    this.keyHandler = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "m") {
        e.preventDefault();
        unlockAudio();
        syncMute(toggleMute());
        return;
      }

      if (this.activeModal === "pause") {
        if (e.key === "Escape" || k === "p" || e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.callbacks.onResume();
        } else if (k === "r") {
          e.preventDefault();
          this.callbacks.onRestart();
        }
        return;
      }

      if (this.activeModal === "wave") {
        if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
          e.preventDefault();
          this.callbacks.onContinueWave();
        }
        return;
      }

      if (this.activeModal === "gameover") {
        if (e.key === "Enter" || e.key === " " || k === "r") {
          e.preventDefault();
          this.callbacks.onRestart();
        } else if (e.key === "Escape") {
          e.preventDefault();
          this.callbacks.onMainMenu();
        }
        return;
      }

      // Active gameplay keys
      if (e.key === "Escape" || k === "p") {
        e.preventDefault();
        this.callbacks.onPauseToggle();
      } else if (e.key === " ") {
        e.preventDefault();
        this.callbacks.onPurgeKey();
      }
    };
    window.addEventListener("keydown", this.keyHandler);
  }

  get hasOpenModal(): boolean {
    return this.activeModal !== "none";
  }

  update(snapshot: HudSnapshot, dt: number): void {
    if (this.scoreEl) this.scoreEl.textContent = snapshot.score.toLocaleString();
    if (this.waveEl) this.waveEl.textContent = String(snapshot.wave);
    if (this.miceEl) this.miceEl.textContent = String(snapshot.miceRemaining);

    // Smooth stamina interpolation
    const lerp = Math.min(1, dt * 0.012);
    this.displayStamina += (snapshot.stamina - this.displayStamina) * lerp;
    const pct = Math.max(0, Math.min(100, (this.displayStamina / snapshot.maxStamina) * 100));

    if (this.staminaValEl) this.staminaValEl.textContent = `${Math.round(pct)}%`;
    if (this.staminaFillEl) {
      this.staminaFillEl.style.width = `${pct.toFixed(1)}%`;
      if (pct > 55) {
        this.staminaFillEl.style.backgroundColor = "var(--emerald)";
      } else if (pct > 25) {
        this.staminaFillEl.style.backgroundColor = "var(--amber)";
      } else {
        this.staminaFillEl.style.backgroundColor = "var(--danger)";
      }
    }

    if (this.bellyValEl) {
      this.bellyValEl.textContent = snapshot.isFull ? "FULL" : `${snapshot.bellyCount}/${snapshot.maxBelly}`;
      this.bellyValEl.style.color = snapshot.isFull ? "var(--accent)" : "var(--ink)";
    }

    for (let i = 0; i < this.bellyPips.length; i++) {
      const pip = this.bellyPips[i];
      pip.classList.toggle("is-filled", !snapshot.isFull && i < snapshot.bellyCount);
      pip.classList.toggle("is-full", snapshot.isFull && i < snapshot.bellyCount);
    }

    // Contextual non-intrusive guidance banner
    let bannerKey = "";
    let bannerHtml = "";
    if (this.activeModal === "none") {
      if (snapshot.isFull) {
        bannerKey = "purge";
        bannerHtml = `<div class="cp-banner is-purge"><span>Belly full — double-tap the cat to purge!</span><span class="cp-banner-key">2× TAP / SPACE</span></div>`;
      } else if (!snapshot.hasLaunchedOnce) {
        bannerKey = "drag";
        bannerHtml = `<div class="cp-banner"><span>Drag back on the cat &amp; release to pounce on mice</span></div>`;
      } else if (snapshot.stamina <= 25) {
        bannerKey = "low-stamina";
        bannerHtml = `<div class="cp-banner"><span>Low stamina — eat mice or grab the green clover</span></div>`;
      }
    }

    if (bannerKey !== this.lastBannerKey && this.bannerSlotEl) {
      this.lastBannerKey = bannerKey;
      this.bannerSlotEl.innerHTML = bannerHtml;
    }
  }

  showPause(): void {
    if (!this.modalHostEl) return;
    this.activeModal = "pause";
    this.modalHostEl.innerHTML = `
      <div class="cp-modal-backdrop" id="cp-pause-bg">
        <div class="cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-m-title">
          <div class="cp-modal-kicker">Paused</div>
          <h2 class="cp-modal-title" id="cp-m-title">Catch Your Breath</h2>
          <p class="cp-modal-desc">
            Drag back on the cat to aim your pounce. Double-tap the cat (or press Space) when your belly hits 5/5 to purge, and watch out for the pile.
          </p>
          <div class="cp-modal-actions">
            <button class="cp-btn cp-btn-primary" id="cp-p-resume" type="button">Resume</button>
            <button class="cp-btn" id="cp-p-restart" type="button">Restart</button>
            <button class="cp-btn" id="cp-p-menu" type="button">Title</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("cp-p-resume")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onResume();
    });
    document.getElementById("cp-p-restart")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onRestart();
    });
    document.getElementById("cp-p-menu")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onMainMenu();
    });
    document.getElementById("cp-pause-bg")?.addEventListener("click", (e) => {
      if ((e.target as HTMLElement)?.id === "cp-pause-bg") this.callbacks.onResume();
    });
  }

  showNextWave(payload: NextWavePayload): void {
    if (!this.modalHostEl) return;
    this.activeModal = "wave";
    this.modalHostEl.innerHTML = `
      <div class="cp-modal-backdrop">
        <div class="cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-m-title">
          <div class="cp-modal-kicker">Wave ${payload.wave - 1} Cleared · +${payload.waveBonus} Bonus</div>
          <h2 class="cp-modal-title" id="cp-m-title">Wave ${payload.wave}</h2>
          <p class="cp-modal-desc">
            Your stamina is restored! Mice are now quicker and spook from farther away — aim ahead of their path.
          </p>
          <div class="cp-modal-metrics">
            <div class="cp-metric">
              <span class="cp-metric-label">Score</span>
              <span class="cp-metric-value is-accent">${payload.score.toLocaleString()}</span>
            </div>
            <div class="cp-metric">
              <span class="cp-metric-label">Mice</span>
              <span class="cp-metric-value">${payload.miceEaten}</span>
            </div>
            <div class="cp-metric">
              <span class="cp-metric-label">Next</span>
              <span class="cp-metric-value">Wave ${payload.wave}</span>
            </div>
          </div>
          <div class="cp-modal-actions">
            <button class="cp-btn cp-btn-primary" id="cp-w-continue" type="button">Start Wave ${payload.wave}</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("cp-w-continue")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onContinueWave();
    });
  }

  showGameOver(payload: GameOverPayload, best: BestRun, isNewRecord: boolean): void {
    if (!this.modalHostEl) return;
    this.activeModal = "gameover";
    this.modalHostEl.innerHTML = `
      <div class="cp-modal-backdrop">
        <div class="cp-modal" role="dialog" aria-modal="true" aria-labelledby="cp-m-title">
          <div class="cp-modal-kicker">${isNewRecord ? "New Personal Record" : "Out of Stamina"}</div>
          <h2 class="cp-modal-title" id="cp-m-title">Run Complete</h2>
          <div class="cp-modal-metrics">
            <div class="cp-metric">
              <span class="cp-metric-label">Score</span>
              <span class="cp-metric-value is-accent">${payload.score.toLocaleString()}</span>
            </div>
            <div class="cp-metric">
              <span class="cp-metric-label">Mice</span>
              <span class="cp-metric-value">${payload.miceEaten}</span>
            </div>
            <div class="cp-metric">
              <span class="cp-metric-label">Best</span>
              <span class="cp-metric-value">${best.score.toLocaleString()}</span>
            </div>
          </div>
          <div class="cp-modal-actions">
            <button class="cp-btn cp-btn-primary" id="cp-go-restart" type="button">Play Again</button>
            <button class="cp-btn" id="cp-go-menu" type="button">Title</button>
          </div>
        </div>
      </div>
    `;
    document.getElementById("cp-go-restart")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onRestart();
    });
    document.getElementById("cp-go-menu")?.addEventListener("click", () => {
      playSound(Sound.Beep);
      this.callbacks.onMainMenu();
    });
  }

  hideModal(): void {
    this.activeModal = "none";
    if (this.modalHostEl) this.modalHostEl.innerHTML = "";
    this.lastBannerKey = "";
  }

  destroy(): void {
    window.removeEventListener("keydown", this.keyHandler);
    this.unsubMute?.();
    getRoot().innerHTML = "";
  }
}
