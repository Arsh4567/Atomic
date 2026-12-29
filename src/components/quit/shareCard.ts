import { lightForCleanDays } from '../../engine/quitEngine';
import { DARK_TEXT_FROM, skyColor, toCss } from '../sky/skyPalette';

const W = 1080;
const H = 1350;

/** Draws the picture people can share. It never says what they are quitting. */
export async function drawShareCard(cleanDays: number): Promise<Blob | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  await document.fonts?.ready;

  const light = lightForCleanDays(cleanDays);
  const hz = H * 0.66;
  const sky = ctx.createLinearGradient(0, 0, 0, hz);
  sky.addColorStop(0, toCss(skyColor(light, 'zenith')));
  sky.addColorStop(0.62, toCss(skyColor(light, 'mid')));
  sky.addColorStop(1, toCss(skyColor(light, 'horizon')));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  if (light < 0.5) {
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 120; i += 1) {
      ctx.globalAlpha = (0.5 - light) * 1.6 * ((i * 37) % 10) * 0.1;
      ctx.beginPath();
      ctx.arc((i * 197.3) % W, (i * 83.7) % (hz * 0.8), 1 + ((i * 13) % 10) / 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  } else {
    const y = hz + 90 - (light - 0.5) * 560;
    const glow = ctx.createRadialGradient(W * 0.66, y, 40, W * 0.66, y, 480);
    glow.addColorStop(0, 'rgba(255, 236, 200, 0.95)');
    glow.addColorStop(0.18, 'rgba(255, 200, 140, 0.5)');
    glow.addColorStop(1, 'rgba(255, 180, 120, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff4dc';
    ctx.beginPath();
    ctx.arc(W * 0.66, y, 74, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let layer = 0; layer < 3; layer += 1) {
    ctx.fillStyle = toCss(skyColor(light, 'ground'));
    ctx.globalAlpha = 0.45 + layer * 0.275;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 12) {
      ctx.lineTo(x, hz - 60 + layer * 62 - Math.sin(x / (210 - layer * 30) + layer * 2) * (34 - layer * 10) - Math.sin(x / 83 + layer) * 10);
    }
    ctx.lineTo(W, H);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // The lamps of the road, two by two into the distance
  const lit = Math.min(90, cleanDays);
  for (let i = 89; i >= 0; i -= 1) {
    const s = 1 / (1 + 4.2 * Math.pow(i / 89, 0.86));
    const drop = (s - 0.19) / 0.81;
    const x = W / 2 + Math.sin((i / 89) * 5.1 + 2.7) * W * 0.3 * s + W * 0.1 * (i / 89) + (i % 2 ? 1 : -1) * W * 0.075 * s;
    const y = hz + 84 + (H - hz - 70) * drop;
    const r = 11 * s;
    if (i < lit) {
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 6);
      halo.addColorStop(0, 'rgba(255, 214, 140, 0.75)');
      halo.addColorStop(1, 'rgba(255, 160, 70, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(x - r * 6, y - r * 6, r * 12, r * 12);
    }
    ctx.fillStyle = i < lit ? '#fff0c8' : 'rgba(255, 255, 255, 0.28)';
    ctx.beginPath();
    ctx.arc(x, y, i < lit ? r : r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = light >= DARK_TEXT_FROM ? '#0f2036' : '#ffffff';
  ctx.textAlign = 'left';
  const face = '"Familjen Grotesk Variable", system-ui, sans-serif';
  ctx.font = `700 340px ${face}`;
  ctx.fillText(String(cleanDays), 76, 392);
  ctx.font = `600 74px ${face}`;
  ctx.fillText(cleanDays === 1 ? 'clean day' : 'clean days', 88, 490);
  ctx.font = `500 38px ${face}`;
  ctx.globalAlpha = 0.92;
  ctx.fillText('One lamp for every day. EloHabit', 88, 560);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

/** Opens the share sheet, or saves the picture where sharing files is not possible. */
export async function shareProgress(cleanDays: number): Promise<'shared' | 'saved' | 'failed'> {
  const blob = await drawShareCard(cleanDays);
  if (!blob) return 'failed';
  const file = new File([blob], `${cleanDays}-clean-days.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return 'shared';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
