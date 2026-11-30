import { CfnOutput } from "aws-cdk-lib";
import type * as dynamodb from "aws-cdk-lib/aws-dynamodb";
import * as iam from "aws-cdk-lib/aws-iam";
import type * as lambda from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";
import { makeFn } from "./lambda-defaults";

export interface MatchPriceProps {
  table: dynamodb.ITableV2;
  commonEnv: Record<string, string>;
}

/** match-price Lambda: brand → exact saltKey generic → savings; persists the scan (TTL 30 days). */
export class MatchPrice extends Construct {
  readonly fn: lambda.IFunction;

  constructor(scope: Construct, id: string, props: MatchPriceProps) {
    super(scope, id);
    const fn = makeFn(this, "MatchPriceFn", "match-price/handler.ts", props.commonEnv);

    // Least privilege: the two calls the code makes. No Scan, no Update/Delete.
    fn.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["dynamodb:Query"],
        resources: [props.table.tableArn, `${props.table.tableArn}/index/GSI2`],
      }),
    );
    fn.addToRolePolicy(new iam.PolicyStatement({ actions: ["dynamodb:PutItem"], resources: [props.table.tableArn] }));

    this.fn = fn;
    new CfnOutput(scope, "MatchPriceFnName", { value: fn.functionName });
  }
}
