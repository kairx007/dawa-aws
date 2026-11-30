import { CfnOutput, Duration, RemovalPolicy } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import * as iam from "aws-cdk-lib/aws-iam";
import type * as lambda from "aws-cdk-lib/aws-lambda";
import * as logs from "aws-cdk-lib/aws-logs";
import type * as s3 from "aws-cdk-lib/aws-s3";
import * as sfn from "aws-cdk-lib/aws-stepfunctions";
import * as tasks from "aws-cdk-lib/aws-stepfunctions-tasks";
import { Construct } from "constructs";
import { makeFn } from "./lambda-defaults";

export interface WorkflowProps {
  bucket: s3.IBucket;
  restApi: apigateway.RestApi;
  extractFn: lambda.IFunction;
  matchPriceFn: lambda.IFunction;
  commonEnv: Record<string, string>;
}

const LAMBDA_TRANSIENT = [
  "Lambda.ServiceException",
  "Lambda.AWSLambdaException",
  "Lambda.SdkClientException",
  "Lambda.TooManyRequestsException",
];

/** speak λ + Express state machine (extract → match-price → speak) + POST /scans via scan-start λ. */
export class Workflow extends Construct {
  constructor(scope: Construct, id: string, props: WorkflowProps) {
    super(scope, id);

    // speak: Polly + S3 audio/* only. Translate is not needed (templates for all languages).
    const speakFn = makeFn(this, "SpeakFn", "speak/handler.ts", { ...props.commonEnv, POLLY_VOICE: "Kajal" });
    speakFn.addToRolePolicy(new iam.PolicyStatement({ actions: ["polly:SynthesizeSpeech"], resources: ["*"] }));
    props.bucket.grantPut(speakFn, "audio/*");
    props.bucket.grantRead(speakFn, "audio/*");

    const invoke = (name: string, fn: lambda.IFunction) =>
      new tasks.LambdaInvoke(this, name, { lambdaFunction: fn, payloadResponseOnly: true, retryOnServiceExceptions: false });

    const unreadable = new sfn.Fail(this, "Unreadable", { error: "UNREADABLE_IMAGE", cause: "No medicines found in the image" });

    const extract = invoke("Extract", props.extractFn)
      .addRetry({ errors: [...LAMBDA_TRANSIENT, "ThrottledError"], maxAttempts: 2, interval: Duration.seconds(2), backoffRate: 2 })
      .addCatch(unreadable, { errors: ["UnreadableImageError", "ModelOutputError"] });

    const matchPrice = invoke("MatchPrice", props.matchPriceFn).addRetry({
      errors: LAMBDA_TRANSIENT,
      maxAttempts: 2,
      interval: Duration.seconds(1),
      backoffRate: 2,
    });

    // speak never throws for audio problems; this Catch covers the Lambda itself failing.
    const done = new sfn.Succeed(this, "Done");
    const withoutAudio = new sfn.Pass(this, "WithoutAudio");
    const speak = invoke("Speak", speakFn)
      .addRetry({ errors: LAMBDA_TRANSIENT, maxAttempts: 1, interval: Duration.seconds(1) })
      .addCatch(withoutAudio, { errors: ["States.ALL"], resultPath: "$.speakError" });
    withoutAudio.next(done);

    const pipeline = matchPrice.next(speak.next(done));
    const definition = new sfn.Choice(this, "HasItems?")
      .when(sfn.Condition.isPresent("$.items"), new sfn.Pass(this, "UseConfirmedItems").next(pipeline))
      .otherwise(extract.next(pipeline));

    const logGroup = new logs.LogGroup(this, "StateMachineLogs", {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    });
    const stateMachine = new sfn.StateMachine(this, "ScanStateMachine", {
      stateMachineName: "dawa-saathi-scan",
      stateMachineType: sfn.StateMachineType.EXPRESS,
      definitionBody: sfn.DefinitionBody.fromChainable(definition),
      timeout: Duration.seconds(27), // API Gateway's integration limit is 29 s
      tracingEnabled: true,
      // ALL events, but no execution data: payloads contain medicine lists (CLAUDE.md privacy rule).
      logs: { destination: logGroup, level: sfn.LogLevel.ALL, includeExecutionData: false },
    });

    // POST /scans → scan-start λ → StartSyncExecution (CORS + error shape + zod validation in code).
    const scanStartFn = makeFn(
      this,
      "ScanStartFn",
      "scan-start/handler.ts",
      { ...props.commonEnv, STATE_MACHINE_ARN: stateMachine.stateMachineArn },
      { timeout: Duration.seconds(28) },
    );
    stateMachine.grantStartSyncExecution(scanStartFn);
    props.restApi.root.addResource("scans").addMethod("POST", new apigateway.LambdaIntegration(scanStartFn));

    new CfnOutput(scope, "StateMachineArn", { value: stateMachine.stateMachineArn });
    new CfnOutput(scope, "SpeakFnName", { value: speakFn.functionName });
  }
}
