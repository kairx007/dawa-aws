import { Stack, type StackProps } from "aws-cdk-lib";
import type { Construct } from "constructs";

export class DawaSaathiStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);
    // Resources (DynamoDB, S3, Lambdas, API Gateway, Step Functions, ...) are added in Phase 01.
  }
}
