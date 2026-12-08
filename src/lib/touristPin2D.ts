/**
 * Loads the 2D tourist avatar image and composites it into a crisp 2D map pin
 * with a translucent glass tapering tip pointing to the exact map coordinate.
 */
async function buildTouristPinCanvas(): Promise<HTMLCanvasElement> {
  const width = 160;
  const height = 216;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;

  const cx = width / 2;
  const cy = 74;
  const radius = 64;
  const tipY = height - 6;

  // 2D translucent clear-glass tapering pointer from circle down to exact pin tip
  const glassGrad = ctx.createLinearGradient(cx - 28, cy + 36, cx + 28, tipY);
  glassGrad.addColorStop(0, "rgba(224, 242, 254, 0.78)");
  glassGrad.addColorStop(0.55, "rgba(186, 230, 253, 0.45)");
  glassGrad.addColorStop(1, "rgba(255, 255, 255, 0.85)");

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(cx - 30, cy + 44);
  ctx.lineTo(cx, tipY);
  ctx.lineTo(cx + 30, cy + 44);
  ctx.closePath();
  ctx.fillStyle = glassGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
  ctx.stroke();
  ctx.restore();

  // Load the uploaded 2D tourist guy image
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = "/icons/tourist-guy.png";
  });

  // Clip to clean circle and draw the tourist guy
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.closePath();
  ctx.clip();
  ctx.drawImage(img, cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();

  // Crisp white ring border around the circular avatar
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();

  return canvas;
}

export async function renderTouristPin2D(): Promise<ImageData> {
  const canvas = await buildTouristPinCanvas();
  const ctx = canvas.getContext("2d")!;
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export async function renderTouristPinDataUrl(): Promise<string> {
  const canvas = await buildTouristPinCanvas();
  return canvas.toDataURL("image/png");
}
