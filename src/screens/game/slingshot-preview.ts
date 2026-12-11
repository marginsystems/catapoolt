import { Point2D } from "../../core/geom";
import { Color, ColorStop, createLinearGradientWithStops, rgbaValues } from "../../registry";
import { atan2, cos, hypot, min, PI, sin, TWO_PI } from "../../system";
import { Cat } from "./cat";

export const drawSlingshotPreview = (context: CanvasRenderingContext2D, cat: Cat, curPointerPos: Point2D): void => {
  const centerX = cat.position.x;
  const centerY = cat.getFloorLevel();

  const dragX = curPointerPos.x;
  const dragY = curPointerPos.y;

  const dragVectorX = dragX - centerX;
  const dragVectorY = dragY - centerY;
  const dragDistance = hypot(dragVectorX, dragVectorY);
  const maxDragDistance = cat.maxDragDistance;

  let visualDragX = dragX;
  let visualDragY = dragY;

  if (dragDistance > maxDragDistance) {
    const scale = maxDragDistance / dragDistance;
    visualDragX = centerX + dragVectorX * scale;
    visualDragY = centerY + dragVectorY * scale;
  }

  const powerRatio = min(dragDistance / maxDragDistance, 1.0);
  const coneLength = min(dragDistance, maxDragDistance);
  const coneAngle = atan2(visualDragY - centerY, visualDragX - centerX);
  const minConeWidth = 8;
  const maxConeWidth = 34;
  const coneWidth = minConeWidth + (maxConeWidth - minConeWidth) * powerRatio;

  if (coneLength > 10) {
    // Warm terracotta aim band matching the storybook palette
    const red = 201;
    const green = 81;
    const blue = 52;
    const alpha = 0.16 + powerRatio * 0.42;

    const colorStops: ColorStop[] = [
      [0, red, green, blue, 0.04],
      [0.35, red, green, blue, alpha * 0.45],
      [1, red, green, blue, alpha],
    ];
    const gradient = createLinearGradientWithStops(context, centerX, centerY, visualDragX, visualDragY, colorStops);

    const perpX = cos(coneAngle + PI / 2);
    const perpY = sin(coneAngle + PI / 2);
    const halfWidth = coneWidth / 2;

    context.fillStyle = gradient;
    context.beginPath();
    context.moveTo(centerX, centerY);
    context.lineTo(visualDragX + perpX * halfWidth, visualDragY + perpY * halfWidth);
    context.lineTo(visualDragX - perpX * halfWidth, visualDragY - perpY * halfWidth);
    context.closePath();
    context.fill();

    // Rounded handle cap at pull point
    context.fillStyle = rgbaValues(red, green, blue, alpha);
    context.beginPath();
    context.arc(visualDragX, visualDragY, halfWidth, coneAngle - PI / 2, coneAngle + PI / 2, false);
    context.fill();

    // Crisp pull-ring anchor dot
    context.fillStyle = Color.White;
    context.strokeStyle = Color.Terracotta;
    context.lineWidth = 2.5;
    context.beginPath();
    context.arc(visualDragX, visualDragY, 6, 0, TWO_PI);
    context.fill();
    context.stroke();
  }
};
