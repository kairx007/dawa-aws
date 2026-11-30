import imageCompression from "browser-image-compression";

/** ≤ 1 MB, long edge ≤ 1568 px, JPEG (Bedrock/Groq vision limits; also faster on mobile data). */
export async function compressImage(file: File): Promise<Blob> {
  try {
    return await imageCompression(file, {
      maxSizeMB: 1,
      maxWidthOrHeight: 1568,
      fileType: "image/jpeg",
      initialQuality: 0.85,
      useWebWorker: true,
    });
  } catch {
    // Some browsers can't decode HEIC etc.; send the original if it is small enough.
    if (file.size <= 3_500_000) return file;
    throw new Error("COMPRESS_FAILED");
  }
}
