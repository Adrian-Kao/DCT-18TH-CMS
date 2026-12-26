import sharp from "sharp";
export async function processImage(bytes: Buffer, expectedSize: number) {
  if (
    bytes.byteLength > 10 * 1024 * 1024 ||
    bytes.byteLength !== expectedSize ||
    !bytes.length
  )
    throw new Error("檔案大小不符或超過 10 MB");
  const pipeline = sharp(bytes, {
    limitInputPixels: 40_000_000,
    failOn: "warning",
  });
  const metadata = await pipeline.metadata();
  if (
    !["jpeg", "png", "webp"].includes(metadata.format ?? "") ||
    (metadata.pages ?? 1) > 1
  )
    throw new Error("僅接受靜態 JPEG、PNG、WebP 圖片");
  return pipeline
    .rotate()
    .resize(2400, 2400, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 84 })
    .toBuffer({ resolveWithObject: true });
}
