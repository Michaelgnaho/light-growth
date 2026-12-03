"use client";
import { createClient } from "@/lib/supabase/client";

const OK = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;

/** Phone photos are big. Shrink them in the browser so uploads are fast on mobile data and stay under the 5 MB limit. */
async function shrink(file: File, maxSide: number): Promise<Blob> {
  if (!OK.includes(file.type)) throw new Error("Please choose a JPG, PNG or WebP image.");
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
    if (scale === 1 && file.size <= MAX_BYTES) return file;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.86));
    if (blob && blob.size <= MAX_BYTES) return blob;
  } catch {
    /* fall through to the size check */
  }
  if (file.size > MAX_BYTES) throw new Error("That image is too big (5 MB at most). Try a smaller one.");
  return file;
}

/** Uploads to a public bucket and returns the file path and its public address. */
export async function uploadImage(bucket: "site-images" | "resource-covers", folder: string, file: File, maxSide = 1600) {
  const blob = await shrink(file, maxSide);
  const ext = blob.type === "image/png" ? "png" : blob.type === "image/webp" ? "webp" : "jpg";
  const path = `${folder}/${crypto.randomUUID()}.${ext}`;
  const supabase = createClient();
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, cacheControl: "31536000" });
  if (error) throw new Error(error.message);
  return { path, url: supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl };
}
