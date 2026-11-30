import { CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { Api } from "./api";
import { readConfig } from "./config";
import { Data } from "./data";
import { DataPipeline } from "./data-pipeline";
import { Extract } from "./extract";
import { Hosting } from "./hosting";
import { MatchPrice } from "./match-price";
import { Workflow } from "./workflow";
import { Observability } from "./observability";

export class DawaSaathiStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    const config = readConfig(this.node);

    // The Amplify URL is always allowed, so one deploy wires hosting and CORS together.
    const hosting = new Hosting(this, "Hosting", { customDomain: config.customDomain });
    const allowedOrigins = [...config.allowedOrigins, hosting.url, ...(hosting.customUrl ? [hosting.customUrl] : [])];

    const data = new Data(this, "Data", { allowedOrigins });

    const commonEnv: Record<string, string> = {
      TABLE_NAME: data.table.tableName,
      BUCKET_NAME: data.bucket.bucketName,
      POWERTOOLS_SERVICE_NAME: "dawa-saathi",
      POWERTOOLS_METRICS_NAMESPACE: "DawaSaathi",
      // Comma-separated; HTTP Lambdas echo the caller's origin when it is in this list.
      ALLOWED_ORIGIN: allowedOrigins.join(","),
    };

    const api = new Api(this, "Api", { allowedOrigins, commonEnv, bucket: data.bucket, table: data.table });
    new DataPipeline(this, "DataPipeline", { bucket: data.bucket, table: data.table, commonEnv });
    const extract = new Extract(this, "Extract", { bucket: data.bucket, commonEnv, config: config.extract });
    const matchPrice = new MatchPrice(this, "MatchPrice", { table: data.table, commonEnv });
    new Workflow(this, "Workflow", {
      bucket: data.bucket,
      restApi: api.restApi,
      extractFn: extract.fn,
      matchPriceFn: matchPrice.fn,
      commonEnv,
    });
    new Observability(this, "Observability", { alertEmail: config.alertEmail });

    new CfnOutput(this, "BucketName", { value: data.bucket.bucketName });
    new CfnOutput(this, "TableName", { value: data.table.tableName });
  }
}
