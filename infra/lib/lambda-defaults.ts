import * as path from "node:path";
import { Duration } from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as nodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as logs from "aws-cdk-lib/aws-logs";
import type { Construct } from "constructs";

const repoRoot = path.join(__dirname, "../..");

export interface FnOptions {
  memorySize?: number;
  timeout?: Duration;
}

/**
 * Standard Lambda for this project. `entry` is relative to `functions/src/`,
 * e.g. "health/handler.ts". Runtime is Node.js 22 (Bun is local tooling only).
 */
export function makeFn(
  scope: Construct,
  id: string,
  entry: string,
  env: Record<string, string>,
  opts: FnOptions = {},
): nodejs.NodejsFunction {
  const logGroup = new logs.LogGroup(scope, `${id}Logs`, {
    retention: logs.RetentionDays.ONE_WEEK,
  });

  return new nodejs.NodejsFunction(scope, id, {
    entry: path.join(repoRoot, "functions/src", entry),
    handler: "handler",
    runtime: lambda.Runtime.NODEJS_22_X,
    architecture: lambda.Architecture.ARM_64,
    memorySize: opts.memorySize ?? 512,
    timeout: opts.timeout ?? Duration.seconds(15),
    tracing: lambda.Tracing.ACTIVE,
    logGroup,
    environment: env,
    projectRoot: repoRoot,
    depsLockFilePath: path.join(repoRoot, "bun.lock"),
    bundling: {
      minify: true,
      sourceMap: true,
      format: nodejs.OutputFormat.ESM,
      target: "node22",
      mainFields: ["module", "main"],
      // Only the AWS SDK is provided by the Lambda runtime; @smithy/* must be bundled
      // (the sdkV3ExcludeSmithyPackages flag would otherwise leave it out and break imports).
      externalModules: ["@aws-sdk/*"],
      // CommonJS dependencies (Powertools tracer, X-Ray SDK) call require(); ESM needs a shim.
      banner:
        "import { createRequire } from 'module'; const require = createRequire(import.meta.url);",
    },
  });
}
