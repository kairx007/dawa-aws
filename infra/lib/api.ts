import { CfnOutput } from "aws-cdk-lib";
import * as apigateway from "aws-cdk-lib/aws-apigateway";
import { Construct } from "constructs";
import { makeFn } from "./lambda-defaults";

export interface ApiProps {
  allowedOrigins: string[];
  commonEnv: Record<string, string>;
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

    new CfnOutput(scope, "ApiUrl", { value: this.restApi.url });
  }
}
