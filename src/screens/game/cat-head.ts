import { Color, wrapContext } from "../../registry";
import { cos, isDev, PI, sin, TWO_PI } from "../../system";

export type EarData = {
  angle: number;
  width: number;
  height: number;
  offsetY: number;
};

export type EyeData = {
  radius: number;
  offsetX: number;
  offsetY: number;
  pupilWidth: number;
  pupilHeight: number;
};

export const earData: EarData = {
  angle: 60,
  width: 21,
  height: 30,
  offsetY: 0,
};

export const eyeData: EyeData = {
  radius: 0.21,
  offsetX: 0.35,
  offsetY: 0.18,
  pupilWidth: 0.32,
  pupilHeight: 1.28,
};

export const drawHead = (
  context: CanvasRenderingContext2D,
  posX: number,
  posY: number,
  radius: number,
  debugDraw = false,
  isFull = false,
  isDragging = false,
): void => {
  context.fillStyle = context.strokeStyle = Color.Black;
  context.lineWidth = 3;

  context.beginPath();
  context.arc(posX, posY, radius, 0, TWO_PI);
  context.fill();
  context.stroke();

  const drawOneSide = () => {
    const halfAngle = (earData.angle * PI) / 360;
    const earOffset = radius * 0.78;
    const earHalfWidth = earData.width / 2;

    const baseX = posX - sin(halfAngle) * earOffset;
    const baseY = posY - cos(halfAngle) * earOffset + earData.offsetY;

    // Outer ear
    context.fillStyle = Color.Black;
    context.beginPath();
    context.moveTo(baseX - earHalfWidth, baseY + 2);
    context.lineTo(baseX + earHalfWidth, baseY + 2);
    context.lineTo(baseX - 1, baseY - earData.height);
    context.closePath();
    context.fill();

    // Subtle warm inner ear triangle
    context.fillStyle = "#5c423d";
    context.beginPath();
    context.moveTo(baseX - earHalfWidth * 0.45, baseY - 2);
    context.lineTo(baseX + earHalfWidth * 0.45, baseY - 2);
    context.lineTo(baseX - 0.5, baseY - earData.height * 0.62);
    context.closePath();
    context.fill();

    // Eye
    const eyeRadius = radius * eyeData.radius;
    const pupilHalfWidth = (eyeRadius * eyeData.pupilWidth) / 2;
    const pupilHalfHeight = (eyeRadius * eyeData.pupilHeight) / 2;
    const eyeX = posX - radius * eyeData.offsetX;
    const eyeY = posY - radius * eyeData.offsetY;

    // Bright emerald iris (amber tint when stuffed full!)
    context.fillStyle = isFull ? "#e8a838" : "#44b86d";
    context.beginPath();
    context.arc(eyeX, eyeY, eyeRadius, 0, TWO_PI);
    context.fill();

    // Vertical cat pupil (slightly wider when aiming)
    const pW = isDragging ? pupilHalfWidth * 1.45 : pupilHalfWidth;
    context.fillStyle = Color.Black;
    context.beginPath();
    context.ellipse(eyeX, eyeY, pW, pupilHalfHeight * 0.85, 0, 0, TWO_PI);
    context.fill();

    // Crisp catchlight glint
    context.fillStyle = Color.White;
    context.beginPath();
    context.arc(eyeX - eyeRadius * 0.28, eyeY - eyeRadius * 0.3, eyeRadius * 0.22, 0, TWO_PI);
    context.fill();

    // Subtle whiskers
    context.strokeStyle = "rgba(29, 25, 23, 0.55)";
    context.lineWidth = 1.4;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(posX - radius * 0.72, posY + radius * 0.1);
    context.lineTo(posX - radius * 1.32, posY + radius * 0.02);
    context.moveTo(posX - radius * 0.7, posY + radius * 0.24);
    context.lineTo(posX - radius * 1.28, posY + radius * 0.32);
    context.stroke();

    // Warm cheek blush when full belly
    if (isFull) {
      context.fillStyle = "rgba(201, 81, 52, 0.45)";
      context.beginPath();
      context.ellipse(posX - radius * 0.52, posY + radius * 0.14, 4.5, 2.8, 0, 0, TWO_PI);
      context.fill();
    }
  };

  drawOneSide();

  wrapContext(context, () => {
    context.translate(posX * 2, 0);
    context.scale(-1, 1);
    drawOneSide();
  });

  // Tiny pink nose triangle
  context.fillStyle = Color.MousePink;
  context.beginPath();
  context.moveTo(posX - 3, posY + radius * 0.08);
  context.lineTo(posX + 3, posY + radius * 0.08);
  context.lineTo(posX, posY + radius * 0.2);
  context.closePath();
  context.fill();

  if (isDev && debugDraw) {
    context.strokeStyle = context.fillStyle = Color.Blue;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(posX, posY, radius, 0, TWO_PI);
    context.stroke();
  }
};
