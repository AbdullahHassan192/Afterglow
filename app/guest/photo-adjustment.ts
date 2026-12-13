export async function adjustPhoto(source: Blob, turn: number, zoom: number): Promise<Blob> {
  const bitmap = await createImageBitmap(source);
  try {
    const sideways = turn % 2 !== 0;
    const width = sideways ? bitmap.height : bitmap.width;
    const height = sideways ? bitmap.width : bitmap.height;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d")!;
    context.translate(width / 2, height / 2);
    context.rotate((turn * Math.PI) / 2);
    context.scale(zoom, zoom);
    context.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob || blob.size > 3 * 1024 * 1024) throw new Error("Try a smaller photo.");
    return blob;
  } finally {
    bitmap.close();
  }
}

export async function fitCombinedUpload(blob: Blob, otherBytes: number) {
  const budget = 4 * 1024 * 1024 - otherBytes;
  if (blob.size <= budget) return blob;
  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement("canvas");
  try {
    for (let scale = 1; scale >= 0.25; scale *= 0.65) {
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext("2d")!;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const file = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.8));
      if (file && file.size <= budget) return file;
    }
    throw new Error("Choose a smaller photo.");
  } finally {
    bitmap.close();
  }
}
