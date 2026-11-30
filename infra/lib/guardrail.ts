import { CfnOutput } from "aws-cdk-lib";
import * as bedrock from "aws-cdk-lib/aws-bedrock";
import { Construct } from "constructs";

const BLOCKED_MESSAGE = "I can only help compare medicine prices. Please ask your doctor or pharmacist.";

/** `dawa-saathi-guardrail`: denies medical advice, anonymises names / phones / emails. */
export class Guardrail extends Construct {
  readonly guardrailId: string;
  readonly guardrailArn: string;
  readonly version: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    const guardrail = new bedrock.CfnGuardrail(this, "Guardrail", {
      name: "dawa-saathi-guardrail",
      description: "Blocks medical advice and masks personal details in prescription extraction",
      blockedInputMessaging: BLOCKED_MESSAGE,
      blockedOutputsMessaging: BLOCKED_MESSAGE,
      topicPolicyConfig: {
        topicsConfig: [
          {
            name: "MedicalAdvice",
            type: "DENY",
            definition: "Advice to start, stop, change or replace a medicine or its dose, or a diagnosis.",
            examples: ["Can I stop my BP tablet?", "Should I take 2 tablets instead of 1?"],
          },
        ],
      },
      sensitiveInformationPolicyConfig: {
        piiEntitiesConfig: [
          { type: "NAME", action: "ANONYMIZE" },
          { type: "PHONE", action: "ANONYMIZE" },
          { type: "EMAIL", action: "ANONYMIZE" },
        ],
      },
    });

    const version = new bedrock.CfnGuardrailVersion(this, "Version", {
      guardrailIdentifier: guardrail.attrGuardrailId,
      description: "Published version used by the extract Lambda",
    });

    this.guardrailId = guardrail.attrGuardrailId;
    this.guardrailArn = guardrail.attrGuardrailArn;
    this.version = version.attrVersion;

    new CfnOutput(scope, "GuardrailId", { value: this.guardrailId });
    new CfnOutput(scope, "GuardrailVersion", { value: this.version });
  }
}
