import { z } from "zod";
import type { Node } from "constructs";

const originsSchema = z.array(z.url()).min(1);
const emailSchema = z.email().optional();

export interface StackConfig {
  allowedOrigins: string[];
  alertEmail?: string;
}

/** Reads and validates CDK context. `allowedOrigins` may be a JSON string (CLI -c) or an array (cdk.json). */
export function readConfig(node: Node): StackConfig {
  const rawOrigins: unknown = node.tryGetContext("allowedOrigins") ?? ["http://localhost:3000"];
  const origins: unknown = typeof rawOrigins === "string" ? JSON.parse(rawOrigins) : rawOrigins;
  const alertEmail: unknown = node.tryGetContext("alertEmail");
  return {
    allowedOrigins: originsSchema.parse(origins),
    alertEmail: emailSchema.parse(alertEmail === "" ? undefined : alertEmail),
  };
}
