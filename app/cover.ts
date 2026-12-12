type Cover = {
  photo?: HTMLImageElement;
  publication?: string;
  note?: string;
  wedding?: boolean;
  crop: number;
  names: string;
  place: string;
  headline: string;
  caption: string;
  by: string;
};

const serif = '"Newsreader Variable", Georgia, serif';
const sans = '"Instrument Sans Variable", sans-serif';
const masthead = 'UnifrakturMaguntia, serif';

export function loadType() {
  return Promise.all([
    document.fonts.load("108px " + masthead),
    document.fonts.load("600 84px " + serif),
    document.fonts.load("400 36px " + serif),
    document.fonts.load("italic 500 28px " + serif),
    document.fonts.load("550 26px " + sans),
  ]);
}

export function downloadCover(canvas: HTMLCanvasElement, filename: string, failed: () => void) {
  canvas.toBlob(blob => {
    if (!blob) return failed();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }, "image/png");
}

// Shrink only when a headline or caption can't fit the allotted lines.
function paragraph(ctx: CanvasRenderingContext2D, text: string, top: number,
  size: number, weight: number, maxLines: number, width: number) {
  const words = text.trim().split(/\s+/);
  let lines: string[];
  do {
    ctx.font = weight + " " + size + "px " + serif;
    lines = [""];
    for (const word of words) {
      const last = lines.length - 1;
      const next = (lines[last] + " " + word).trim();
      if (lines[last] && ctx.measureText(next).width > width) lines.push(word);
      else lines[last] = next;
    }
    if (lines.length <= maxLines) break;
    size -= 2;
  } while (size >= 16);
  const height = size * (weight > 500 ? 1 : 1.17);
  const start = top + size * .82;
  lines.forEach((line, i) => ctx.fillText(line, 540, start + height * i, width));
  return top + lines.length * height;
}

export function paintCover(canvas: HTMLCanvasElement, cover: Cover) {
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#faf8f1";
  ctx.fillRect(0, 0, 1080, 1350);
  ctx.fillStyle = "#1e1c18";
  ctx.textAlign = "center";
  const name = cover.publication || "The Wedding Times";
  ctx.font = /^[a-zA-Z0-9 &'.-]+$/.test(name) ? "108px " + masthead : "600 97px " + serif;
  ctx.fillText(name, 540, 136, 980);
  ctx.fillRect(48, 163, 984, 4);
  ctx.fillRect(48, 229, 984, 2);
  ctx.font = "550 26px " + sans;
  ctx.textAlign = "left";
  ctx.fillText(cover.names, 48, 207, 470);
  ctx.textAlign = "right";
  ctx.fillText(cover.place, 1032, 207, 470);

  if (cover.photo) paintPhoto(ctx, cover.photo, cover.crop);
  else paintAnnouncement(ctx);

  ctx.textAlign = "center";
  const justNames = cover.wedding && !cover.caption.trim() && !cover.note?.trim();
  const top = justNames ? 970 : cover.wedding ? 880 : 899;
  const end = paragraph(ctx, cover.headline, top, cover.wedding && !justNames ? 64 : 86, 620, 2, 975);
  if (cover.wedding) {
    const bottom = cover.caption ? paragraph(ctx, cover.caption, end + 18, 32, 400, 3, 925) : end;
    if (cover.note) {
      ctx.fillRect(440, bottom + 14, 200, 1);
      paragraph(ctx, cover.note, bottom + 33, 26, 450, 2, 940);
    }
  } else paragraph(ctx, cover.caption, end + 24, 36, 400, 3, 920);
  ctx.fillRect(48, 1250, 984, 2);
  ctx.font = "italic 500 29px " + serif;
  ctx.textAlign = "left";
  ctx.fillText(cover.by ? "By " + cover.by : "Guestpaper", 48, 1305, 630);
  ctx.textAlign = "right";
  ctx.fillText(cover.wedding ? "The wedding edition" : "The guest edition", 1032, 1305);
}

function paintPhoto(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, crop: number) {
  const scale = Math.max(984 / photo.naturalWidth, 600 / photo.naturalHeight);
  const w = 984 / scale;
  const h = 600 / scale;
  const x = (photo.naturalWidth - w) * crop / 100;
  const y = (photo.naturalHeight - h) * crop / 100;
  ctx.drawImage(photo, x, y, w, h, 48, 255, 984, 600);
  // Convert the cropped pixels only, including on browsers without canvas filters.
  const pixels = ctx.getImageData(48, 255, 984, 600);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const value = data[i] * .299 + data[i + 1] * .587 + data[i + 2] * .114;
    data[i] = data[i + 1] = data[i + 2] = value;
  }
  ctx.putImageData(pixels, 48, 255);
}

function paintAnnouncement(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.fillStyle = "#efebe0";
  ctx.fillRect(48, 255, 984, 600);
  ctx.strokeStyle = "#ac2c27";
  ctx.translate(540, 542);
  for (let i = 0; i < 72; i++) {
    ctx.rotate(Math.PI / 36);
    ctx.beginPath();
    ctx.moveTo(0, 186);
    ctx.lineTo(0, i % 3 ? 199 : 218);
    ctx.stroke();
  }
  for (const x of [-58, 58]) {
    for (const r of [84, 88, 96]) {
      ctx.lineWidth = r === 88 ? 5 : 2;
      ctx.beginPath();
      ctx.arc(x, 0, r, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  ctx.restore();
}
