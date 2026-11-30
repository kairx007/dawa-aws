import { S3Client } from "@aws-sdk/client-s3";
import { tracer } from "./powertools.js";

/** Created once per container for warm-start reuse. */
export const s3 = tracer.captureAWSv3Client(new S3Client({}));
