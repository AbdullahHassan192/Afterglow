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
