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
