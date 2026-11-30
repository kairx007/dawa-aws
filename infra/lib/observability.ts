import { Annotations } from "aws-cdk-lib";
import * as budgets from "aws-cdk-lib/aws-budgets";
import { Construct } from "constructs";

export interface ObservabilityProps {
  /** Email for budget alerts. Optional at synth time; required for alerts to be sent. */
  alertEmail?: string;
}

/** $20 monthly cost budget with 50% / 100% ACTUAL alerts. Dashboard + alarms come later. */
export class Observability extends Construct {
  constructor(scope: Construct, id: string, props: ObservabilityProps) {
    super(scope, id);

    const thresholds = [50, 100];
    const notificationsWithSubscribers = props.alertEmail
      ? thresholds.map((threshold) => ({
          notification: {
            notificationType: "ACTUAL",
            comparisonOperator: "GREATER_THAN",
            threshold,
            thresholdType: "PERCENTAGE",
          },
          subscribers: [{ subscriptionType: "EMAIL", address: props.alertEmail as string }],
        }))
      : undefined;

    if (!props.alertEmail) {
      Annotations.of(this).addWarning(
        "No alertEmail context set: budget is created without email alerts. Deploy with -c alertEmail=you@example.com",
      );
    }

    new budgets.CfnBudget(this, "MonthlyBudget", {
      budget: {
        budgetName: "dawa-saathi-monthly",
        budgetType: "COST",
        timeUnit: "MONTHLY",
        budgetLimit: { amount: 20, unit: "USD" },
      },
      notificationsWithSubscribers,
    });
  }
}
