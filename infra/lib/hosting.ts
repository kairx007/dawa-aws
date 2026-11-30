import { CfnOutput } from "aws-cdk-lib";
import * as amplify from "aws-cdk-lib/aws-amplify";
import { Construct } from "constructs";

/**
 * Amplify Hosting for the static web app (web/out), manual-deploy style: the app and branch are
 * defined here; `web/scripts/deploy.sh` uploads a zip of the build. No GitHub connection needed.
 */
export class Hosting extends Construct {
  /** e.g. https://main.d1abc2def3.amplifyapp.com */
  readonly url: string;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    const app = new amplify.CfnApp(this, "WebApp", {
      name: "dawa-saathi-web",
      platform: "WEB",
      customRules: [{ source: "/<*>", target: "/404.html", status: "404" }],
    });
    new amplify.CfnBranch(this, "Main", {
      appId: app.attrAppId,
      branchName: "main",
      stage: "PRODUCTION",
      enableAutoBuild: false,
    });

    this.url = `https://main.${app.attrDefaultDomain}`;
    new CfnOutput(scope, "WebAppId", { value: app.attrAppId });
    new CfnOutput(scope, "WebUrl", { value: this.url });
  }
}
