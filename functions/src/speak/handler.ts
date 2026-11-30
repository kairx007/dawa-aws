import { PollyClient, SynthesizeSpeechCommand, type Engine, type VoiceId } from "@aws-sdk/client-polly";
import { GetObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { ScanResultSchema, type ScanResult } from "@ds/shared";
import { logger } from "../lib/powertools.js";
import { s3 } from "../lib/s3.js";
import { audioLang, speechText, summaryText } from "./templates.js";

const polly = new PollyClient({});
const URL_TTL_SECONDS = 3600;

const VOICES: ReadonlyArray<{ engine: Engine; voice: VoiceId }> = [
  { engine: "neural", voice: (process.env.POLLY_VOICE ?? "Kajal") as VoiceId },
  { engine: "standard", voice: "Aditi" },
];

async function synthesize(text: string, languageCode: "hi-IN" | "en-IN"): Promise<Uint8Array> {
  let lastError: unknown;
  for (const { engine, voice } of VOICES) {
    try {
      const res = await polly.send(
        new SynthesizeSpeechCommand({ Engine: engine, VoiceId: voice, LanguageCode: languageCode, OutputFormat: "mp3", TextType: "text", Text: text }),
      );
      if (res.AudioStream) return await res.AudioStream.transformToByteArray();
    } catch (err) {
      lastError = err;
      logger.warn("polly voice failed, trying fallback", { engine, voice });
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Polly returned no audio");
}

/** Adds summaryText and (best effort) a 1 h audio URL. Audio problems never fail the scan. */
export const handler = async (event: unknown): Promise<ScanResult> => {
  const started = Date.now();
  const result = ScanResultSchema.parse(event);
  const withText: ScanResult = { ...result, summaryText: summaryText(result) };

  try {
    const bucket = process.env.BUCKET_NAME;
    if (!bucket) throw new Error("BUCKET_NAME must be set");
    const lang = audioLang(result.lang);
    const audio = await synthesize(speechText(result), lang === "hi" ? "hi-IN" : "en-IN");
    const key = `audio/${result.scanId}.mp3`;
    await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: audio, ContentType: "audio/mpeg" }));
    const audioUrl = await getSignedUrl(s3, new GetObjectCommand({ Bucket: bucket, Key: key }), { expiresIn: URL_TTL_SECONDS });
    logger.info("speak complete", { scanId: result.scanId, audioBytes: audio.length, ms: Date.now() - started });
    return { ...withText, audioUrl };
  } catch (err) {
    logger.warn("audio skipped", { scanId: result.scanId, error: err instanceof Error ? err.name : "unknown" });
    return withText;
  }
};
