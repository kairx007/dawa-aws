import { randomUUID } from "node:crypto";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { UploadRequestSchema, type UploadRequest, type UploadResponse } from "@ds/shared";
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";
import { badRequest, ok, serverError } from "../lib/http.js";
import { logger } from "../lib/powertools.js";

export const EXPIRES_IN = 300;

/**
 * Own client: without WHEN_REQUIRED, SDK v3 adds a CRC32 checksum to presigned PUTs that a
 * browser's plain PUT does not send, and S3 rejects the upload.
 */
const s3 = new S3Client({ requestChecksumCalculation: "WHEN_REQUIRED" });

const EXT: Readonly<Record<UploadRequest["contentType"], string>> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export const newKey = (contentType: UploadRequest["contentType"]): string => `rx-images/${randomUUID()}.${EXT[contentType]}`;

export function parseUploadRequest(body: string | null): UploadRequest | null {
  try {
    const p = UploadRequestSchema.safeParse(JSON.parse(body ?? ""));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}

export const handler = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const req = parseUploadRequest(event.body);
  if (!req) return badRequest("BAD_REQUEST", "contentType must be image/jpeg, image/png or image/webp");
  try {
    const key = newKey(req.contentType);
    const uploadUrl = await getSignedUrl(
      s3,
      new PutObjectCommand({ Bucket: process.env.BUCKET_NAME, Key: key, ContentType: req.contentType }),
      { expiresIn: EXPIRES_IN },
    );
    logger.info("upload url issued", { contentType: req.contentType });
    const res: UploadResponse = { uploadUrl, key, expiresIn: EXPIRES_IN };
    return ok(res);
  } catch (err) {
    logger.error("upload url failed", { error: err instanceof Error ? err.name : "unknown" });
    return serverError();
  }
};
