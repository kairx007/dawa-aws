import { CfnOutput, Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";
import { Api } from "./api";
import { readConfig } from "./config";
import { Data } from "./data";
import { DataPipeline } from "./data-pipeline";
import { Extract } from "./extract";
import { MatchPrice } from "./match-price";
import { Workflow } from "./workflow";
import { Observability } from "./observability";

export class DawaSaathiStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    const config = readConfig(this.node);

    const data = new Data(this, "Data", { allowedOrigins: config.allowedOrigins });

    const commonEnv: Record<string, string> = {
      TABLE_NAME: data.table.tableName,
      BUCKET_NAME: data.bucket.bucketName,
      POWERTOOLS_SERVICE_NAME: "dawa-saathi",
      POWERTOOLS_METRICS_NAMESPACE: "DawaSaathi",
      // Single origin for Lambda responses; multi-origin echo comes with the Amplify URL (Phase 08).
      ALLOWED_ORIGIN: config.allowedOrigins[0] ?? "http://localhost:3000",
    };

    const api = new Api(this, "Api", { allowedOrigins: config.allowedOrigins, commonEnv, bucket: data.bucket, table: data.table });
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
