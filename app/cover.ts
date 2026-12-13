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

const serif = '"Newsreader Variable", Georgia, "Noto Sans Arabic", serif';
const sans = '"Instrument Sans Variable", "Noto Sans Arabic", sans-serif';
const masthead = 'UnifrakturMaguntia, "Newsreader Variable", serif';

export function loadType() {
  return Promise.all([
    document.fonts.load("108px " + masthead),
    document.fonts.load("600 84px " + serif),
    document.fonts.load("400 36px " + serif),
    document.fonts.load("italic 500 28px " + serif),
    document.fonts.load("550 26px " + sans),
  ]);
}

export function downloadCover(canvas: HTMLCanvasElement, filename: string, failed: () => void, started?: () => void) {
  canvas.toBlob((blob) => {
    if (!blob) return failed();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename;
    link.click();
    started?.();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }, "image/png");
}

// Shrink only when a headline or caption can't fit the allotted lines.
function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  top: number,
  size: number,
  weight: number,
  maxLines: number,
  width: number,
) {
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
  const start = top + size * 0.82;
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
  const face = /^[\p{Script=Latin}\p{N}\p{P} &]+$/u.test(name) ? masthead : serif;
  let size = 108;
  ctx.font = size + "px " + face;
  while (ctx.measureText(name).width > 980 && size > 62) ctx.font = (size -= 2) + "px " + face;
  if (ctx.measureText(name).width <= 980) ctx.fillText(name, 540, 92 + size * 0.38, 980);
  else {
    const chars = Array.from(name);
    const spaces = chars.flatMap((c, i) => (c === " " ? [i] : []));
    const split =
      spaces.sort((a, b) => Math.abs(a - chars.length / 2) - Math.abs(b - chars.length / 2))[0] ??
      Math.ceil(chars.length / 2);
    ctx.font = "58px " + face;
    ctx.fillText(chars.slice(0, split).join("").trim(), 540, 75, 980);
    ctx.fillText(chars.slice(split).join("").trim(), 540, 137, 980);
  }
  ctx.fillRect(48, 163, 984, 4);
  ctx.fillRect(48, 229, 984, 2);
  ctx.font = "550 26px " + sans;
  ctx.textAlign = "left";
  ctx.fillText(cover.names, 48, 207, 470);
  ctx.textAlign = "right";
  ctx.fillText(cover.place, 1032, 207, 470);

  if (cover.photo) paintPhoto(ctx, cover.photo, cover.crop);
  else paintAnnouncement(ctx, cover);

  ctx.textAlign = "center";
  const justNames = cover.wedding && !cover.caption.trim() && !cover.note?.trim();
  const top = justNames ? 970 : cover.wedding ? 880 : 899;
  const end =
    !cover.photo && cover.wedding
      ? 850
      : paragraph(ctx, cover.headline, top, cover.wedding && !justNames ? 64 : 86, 620, 2, 975);
  if (!cover.photo && justNames) {
    ctx.font = "italic 500 44px " + serif;
    ctx.fillText("A special edition by our family and friends", 540, 1050, 930);
  } else if (cover.wedding) {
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
  const x = ((photo.naturalWidth - w) * crop) / 100;
  const y = ((photo.naturalHeight - h) * crop) / 100;
  ctx.drawImage(photo, x, y, w, h, 48, 255, 984, 600);
  // Convert the cropped pixels only, including on browsers without canvas filters.
  const pixels = ctx.getImageData(48, 255, 984, 600);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const value = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    data[i] = data[i + 1] = data[i + 2] = value;
  }
  ctx.putImageData(pixels, 48, 255);
}

function paintAnnouncement(ctx: CanvasRenderingContext2D, cover: Cover) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.fillStyle = "#efeade";
  ctx.fillRect(48, 255, 984, 600);
  ctx.strokeStyle = "#a99a84";
  ctx.lineWidth = 2;
  ctx.strokeRect(64, 271, 952, 568);
  ctx.fillStyle = "#ac2c27";
  ctx.font = "italic 500 44px " + serif;
  ctx.fillText("The wedding of", 540, 393);
  ctx.fillStyle = "#1e1c18";
  const names = cover.headline.split(" & ");
  if (names.length === 2) {
    ctx.font = "550 103px " + serif;
    ctx.fillText(names[0], 540, 514, 875);
    ctx.fillText(names[1], 540, 711, 875);
    ctx.font = "italic 500 79px " + serif;
    ctx.fillStyle = "#ac2c27";
    ctx.fillText("&", 540, 608);
    ctx.fillRect(373, 578, 100, 2);
    ctx.fillRect(607, 578, 100, 2);
  } else {
    paragraph(ctx, cover.headline, 490, 99, 540, 2, 860);
  }
  ctx.fillStyle = "#1e1c18";
  ctx.font = "500 30px " + sans;
  ctx.fillText(cover.place, 540, 788, 860);
  ctx.restore();
}
