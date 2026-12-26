import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { processImage } from "../src/lib/images";
describe("uploaded image processing", () => {
  it("decodes actual image data and produces a resized WebP", async () => {
    const input = await sharp({
      create: { width: 4000, height: 1000, channels: 3, background: "#557744" },
    })
      .png()
      .toBuffer();
    const result = await processImage(input, input.length);
    expect(result.info.format).toBe("webp");
    expect(result.info.width).toBe(2400);
    expect(result.info.height).toBe(600);
    expect(result.data.length).toBeLessThan(input.length);
  });
  it("does not enlarge a small original", async () => {
    const input = await sharp({
      create: { width: 30, height: 20, channels: 3, background: "#ffffff" },
    })
      .jpeg()
      .toBuffer();
    const result = await processImage(input, input.length);
    expect(result.info.width).toBe(30);
  });
  it("rejects mismatched sizes, fake image content, and unsupported formats", async () => {
    const fake = Buffer.from("<svg onload='alert(1)'></svg>");
    await expect(processImage(fake, fake.length + 1)).rejects.toThrow(/大小/);
    await expect(processImage(fake, fake.length)).rejects.toThrow();
    const tiff = await sharp({
      create: { width: 5, height: 5, channels: 3, background: "red" },
    })
      .tiff()
      .toBuffer();
    await expect(processImage(tiff, tiff.length)).rejects.toThrow(/靜態/);
    await expect(
      processImage(Buffer.alloc(10 * 1024 * 1024 + 1), 10 * 1024 * 1024 + 1),
    ).rejects.toThrow(/10 MB/);
  });
});
