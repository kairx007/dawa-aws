import { CfnOutput, Duration, TimeZone } from "aws-cdk-lib";
import type * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import type * as s3 from "aws-cdk-lib/aws-s3";
import * as scheduler from "aws-cdk-lib/aws-scheduler";
import * as targets from "aws-cdk-lib/aws-scheduler-targets";
import { Construct } from "constructs";
import { makeFn } from "./lambda-defaults";

export interface DataPipelineProps {
  bucket: s3.IBucket;
  table: dynamodb.ITableV2;
  commonEnv: Record<string, string>;
}

/** etl-loader Lambda (raw-data/*.csv → DynamoDB) refreshed weekly by EventBridge Scheduler. */
export class DataPipeline extends Construct {
  constructor(scope: Construct, id: string, props: DataPipelineProps) {
    super(scope, id);

    const fn = makeFn(this, "EtlLoaderFn", "etl-loader/handler.ts", props.commonEnv, {
      memorySize: 1024,
      timeout: Duration.minutes(5),
    });

    // Least privilege: read raw-data/* only, and BatchWriteItem only on the table.
    props.bucket.grantRead(fn, "raw-data/*");
    fn.addToRolePolicy(
      new iam.PolicyStatement({ actions: ["dynamodb:BatchWriteItem"], resources: [props.table.tableArn] }),
    );

    new scheduler.Schedule(this, "WeeklyRefresh", {
      description: "Weekly reload of PMBJP generics, brands and Kendras",
      schedule: scheduler.ScheduleExpression.cron({
        minute: "0",
        hour: "3",
        weekDay: "SUN",
        timeZone: TimeZone.ASIA_KOLKATA,
      }),
      target: new targets.LambdaInvoke(fn, {
        input: scheduler.ScheduleTargetInput.fromObject({}),
        retryAttempts: 1,
      }),
    });

    new CfnOutput(scope, "EtlLoaderFnName", { value: fn.functionName });
  }
}
