import { CfnOutput } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import type * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import type * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";
import { makeFn } from "./lambda-defaults";

export interface ApiProps {
  allowedOrigins: string[];
  commonEnv: Record<string, string>;
  bucket: s3.IBucket;
  table: dynamodb.ITableV2;
}

/** REST API skeleton. Routes beyond /health are added in later phases. */
export class Api extends Construct {
  readonly restApi: apigateway.RestApi;

  constructor(scope: Construct, id: string, props: ApiProps) {
    super(scope, id);

    this.restApi = new apigateway.RestApi(this, "RestApi", {
      restApiName: "dawa-saathi-api",
      deployOptions: {
        stageName: "v1",
        throttlingRateLimit: 5,
        throttlingBurstLimit: 10,
        tracingEnabled: true,
        metricsEnabled: true,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: props.allowedOrigins,
        allowMethods: ["GET", "POST", "OPTIONS"],
        allowHeaders: ["Content-Type"],
      },
    });

    const healthFn = makeFn(this, "HealthFn", "health/handler.ts", props.commonEnv);
    this.restApi.root
      .addResource("health")
      .addMethod("GET", new apigateway.LambdaIntegration(healthFn));

    // POST /uploads → 5-minute presigned PUT. Only s3:PutObject on rx-images/* (grantPut would add more).
    const uploadFn = makeFn(this, "UploadUrlFn", "upload-url/handler.ts", props.commonEnv);
    uploadFn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ["s3:PutObject"], resources: [props.bucket.arnForObjects("rx-images/*")] }),
    );
    this.restApi.root.addResource("uploads").addMethod("POST", new apigateway.LambdaIntegration(uploadFn));

    // GET /kendras → exact PIN, then GSI2 PIN3 fallback. Read only: Query on table + GSI2.
    const kendrasFn = makeFn(this, "KendrasFn", "kendras/handler.ts", props.commonEnv);
    kendrasFn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:Query"],
        resources: [props.table.tableArn, `${props.table.tableArn}/index/GSI2`],
      }),
    );
    this.restApi.root.addResource("kendras").addMethod("GET", new apigateway.LambdaIntegration(kendrasFn));

    new CfnOutput(scope, "ApiUrl", { value: this.restApi.url });
  }
}
