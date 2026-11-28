/** Shrinks a chosen picture to a square-bounded JPEG small enough to keep in the database. */
export async function resizeImage(file: File, size = 400) {
  const bitmap = await createImageBitmap(file);
  const ratio = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * ratio);
  canvas.height = Math.round(bitmap.height * ratio);

  const context = canvas.getContext("2d")!;
  // JPEG has no transparency; paint white rather than black behind PNGs.
  context.fillStyle = "#fff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();

  const url = canvas.toDataURL("image/jpeg", 0.85);
  return { contentType: "image/jpeg" as const, data: url.slice(url.indexOf(",") + 1) };
}
