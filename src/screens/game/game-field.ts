import { IRenderable } from "../../core/display";
import { Color, wrapContext } from "../../registry";

export interface IGameFieldSizeProvider {
  width: number;
  height: number;
}

export interface GameField extends IGameFieldSizeProvider, IRenderable {
  bufferZone: number;
}

interface LawnDetail {
  x: number;
  y: number;
  kind: "tuft" | "flower" | "pebble";
  scale: number;
  color: string;
}

const seeded = (seed: number): (() => number) => {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
};

export const createGameField = (width: number, height: number, bufferZone: number): GameField => {
  const rand = seeded(42019);
  const details: LawnDetail[] = [];

  // Subtle sunlit lawn tufts & tiny wildflowers inside the courtyard
  for (let i = 0; i < 68; i++) {
    const x = 36 + rand() * (width - 72);
    const y = 36 + rand() * (height - 72);
    const roll = rand();
    if (roll < 0.68) {
      details.push({ x, y, kind: "tuft", scale: 0.75 + rand() * 0.6, color: "#d7d0be" });
    } else if (roll < 0.88) {
      details.push({
        x,
        y,
        kind: "flower",
        scale: 0.8 + rand() * 0.5,
        color: rand() < 0.5 ? "#e6b85c" : "#d98b78",
      });
    } else {
      details.push({ x, y, kind: "pebble", scale: 0.7 + rand() * 0.6, color: "#dfd7c6" });
    }
  }

  // Outer sage-meadow grass blades in the buffer zone
  const outerTufts: Array<{ x: number; y: number; scale: number }> = [];
  for (let i = 0; i < 64; i++) {
    const side = i % 4;
    let x = 0;
    let y = 0;
    if (side === 0) {
      x = -bufferZone + 20 + rand() * (width + bufferZone * 2 - 40);
      y = -bufferZone + 18 + rand() * (bufferZone - 34);
    } else if (side === 1) {
      x = -bufferZone + 20 + rand() * (width + bufferZone * 2 - 40);
      y = height + 16 + rand() * (bufferZone - 34);
    } else if (side === 2) {
      x = -bufferZone + 18 + rand() * (bufferZone - 34);
      y = rand() * height;
    } else {
      x = width + 16 + rand() * (bufferZone - 34);
      y = rand() * height;
    }
    outerTufts.push({ x, y, scale: 0.8 + rand() * 0.55 });
  }

  return {
    width,
    height,
    bufferZone,
    render(context) {
      // Warm sage outer meadow extending far past viewport edges
      const outerPad = bufferZone + 600;
      context.fillStyle = Color.OuterMeadow;
      context.fillRect(-outerPad, -outerPad, width + outerPad * 2, height + outerPad * 2);

      // Soft botanical grass blades in the outer sage border
      context.strokeStyle = "#b8c39f";
      context.lineWidth = 1.6;
      context.lineCap = "round";
      for (const t of outerTufts) {
        const s = 6 * t.scale;
        context.beginPath();
        context.moveTo(t.x, t.y);
        context.lineTo(t.x - s * 0.6, t.y - s);
        context.moveTo(t.x, t.y);
        context.lineTo(t.x + s * 0.15, t.y - s * 1.15);
        context.moveTo(t.x, t.y);
        context.lineTo(t.x + s * 0.75, t.y - s * 0.8);
        context.stroke();
      }

      // Courtyard soft drop-edge shadow
      context.fillStyle = "rgba(31, 26, 23, 0.08)";
      context.fillRect(6, 6, width, height);

      // Sunlit cream-linen courtyard lawn
      context.fillStyle = Color.Lawn;
      context.fillRect(0, 0, width, height);

      // Delicate woven courtyard tile grid (very low contrast, aids spatial speed perception!)
      context.strokeStyle = "rgba(136, 124, 112, 0.09)";
      context.lineWidth = 1;
      context.beginPath();
      for (let gx = 160; gx < width; gx += 160) {
        context.moveTo(gx, 0);
        context.lineTo(gx, height);
      }
      for (let gy = 150; gy < height; gy += 150) {
        context.moveTo(0, gy);
        context.lineTo(width, gy);
      }
      context.stroke();

      // Subtle lawn tufts, petals & smooth courtyard pebbles
      for (const d of details) {
        if (d.kind === "tuft") {
          const s = 5 * d.scale;
          context.strokeStyle = d.color;
          context.lineWidth = 1.4;
          context.lineCap = "round";
          context.beginPath();
          context.moveTo(d.x, d.y);
          context.lineTo(d.x - s * 0.6, d.y - s * 0.9);
          context.moveTo(d.x, d.y);
          context.lineTo(d.x + s * 0.1, d.y - s * 1.1);
          context.moveTo(d.x, d.y);
          context.lineTo(d.x + s * 0.65, d.y - s * 0.8);
          context.stroke();
        } else if (d.kind === "flower") {
          context.fillStyle = d.color;
          context.beginPath();
          context.arc(d.x, d.y, 2.2 * d.scale, 0, Math.PI * 2);
          context.fill();
        } else {
          context.fillStyle = d.color;
          context.beginPath();
          context.ellipse(d.x, d.y, 5 * d.scale, 2.8 * d.scale, 0.2, 0, Math.PI * 2);
          context.fill();
        }
      }

      // Warm terracotta inner trim & crisp espresso ink border
      context.strokeStyle = Color.CourtyardTrim;
      context.lineWidth = 6;
      context.strokeRect(-3, -3, width + 6, height + 6);

      context.strokeStyle = Color.DarkGray;
      context.lineWidth = 2.5;
      context.strokeRect(0, 0, width, height);

      // Corner garden stone markers
      wrapContext(context, () => {
        const corners = [
          [0, 0],
          [width, 0],
          [0, height],
          [width, height],
        ];
        for (const [cx, cy] of corners) {
          context.fillStyle = Color.White;
          context.strokeStyle = Color.DarkGray;
          context.lineWidth = 2;
          context.fillRect(cx - 7, cy - 7, 14, 14);
          context.strokeRect(cx - 7, cy - 7, 14, 14);
        }
      });
    },
  };
};
