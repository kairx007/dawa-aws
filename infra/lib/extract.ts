import { CfnOutput, Duration, Stack } from "aws-cdk-lib";
import * as iam from "aws-cdk-lib/aws-iam";
import type * as lambda from "aws-cdk-lib/aws-lambda";
import type * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";
import type { ExtractConfig } from "./config";
import { Guardrail } from "./guardrail";
import { makeFn } from "./lambda-defaults";

export interface ExtractProps {
  bucket: s3.IBucket;
  commonEnv: Record<string, string>;
  config: ExtractConfig;
}

/** extract Lambda. Provider (bedrock | groq) is chosen by CDK context `extractProvider`. */
export class Extract extends Construct {
  readonly fn: lambda.IFunction;

  constructor(scope: Construct, id: string, props: ExtractProps) {
    super(scope, id);
    const stack = Stack.of(this);
    const { config } = props;
    const env: Record<string, string> = { ...props.commonEnv, EXTRACT_PROVIDER: config.provider };
    const statements: iam.PolicyStatement[] = [];

    if (config.provider === "bedrock") {
      const guardrail = new Guardrail(this, "Guardrail");
      Object.assign(env, {
        BEDROCK_MODEL_ID: config.bedrockModelId,
        GUARDRAIL_ID: guardrail.guardrailId,
        GUARDRAIL_VERSION: guardrail.version,
      });
      statements.push(
        new iam.PolicyStatement({
          actions: ["bedrock:InvokeModel"],
          resources: [
            stack.formatArn({ service: "bedrock", resource: "inference-profile", resourceName: config.bedrockModelId }),
            // Cross-region profiles route to foundation models in other Regions.
            "arn:aws:bedrock:*::foundation-model/*",
          ],
        }),
        new iam.PolicyStatement({ actions: ["bedrock:ApplyGuardrail"], resources: [guardrail.guardrailArn] }),
      );
    } else {
      Object.assign(env, { GROQ_MODEL_ID: config.groqModelId, GROQ_API_KEY_PARAM: config.groqApiKeyParam });
      statements.push(
        new iam.PolicyStatement({
          actions: ["ssm:GetParameter"],
          resources: [
            stack.formatArn({
              service: "ssm",
              resource: "parameter",
              resourceName: config.groqApiKeyParam.replace(/^\//, ""),
            }),
          ],
        }),
      );
    }

    const fn = makeFn(this, "ExtractFn", "extract/handler.ts", env, {
      memorySize: 1024,
      timeout: Duration.seconds(25),
    });
    props.bucket.grantRead(fn, "rx-images/*");
    for (const s of statements) fn.addToRolePolicy(s);
    this.fn = fn;

    new CfnOutput(scope, "ExtractFnName", { value: fn.functionName });
    new CfnOutput(scope, "ExtractProvider", { value: config.provider });
  }
}
