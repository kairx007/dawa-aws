import { CfnOutput } from "aws-cdk-lib";
import * as amplify from "aws-cdk-lib/aws-amplify";
import { Construct } from "constructs";

/**
 * Amplify Hosting for the static web app (web/out), manual-deploy style: the app and branch are
 * defined here; `web/scripts/deploy.sh` uploads a zip of the build. No GitHub connection needed.
 */
export interface HostingProps {
  /** Optional custom domain, e.g. "dawasaathi.kairx.dev" (DNS managed outside AWS). */
  customDomain?: string;
}

export class Hosting extends Construct {
  /** e.g. https://main.d1abc2def3.amplifyapp.com */
  readonly url: string;
  /** e.g. https://dawasaathi.kairx.dev (when customDomain is set) */
  readonly customUrl?: string;

  constructor(scope: Construct, id: string, props: HostingProps = {}) {
    super(scope, id);

    const app = new amplify.CfnApp(this, "WebApp", {
      name: "dawa-saathi-web",
      platform: "WEB",
      customRules: [{ source: "/<*>", target: "/404.html", status: "404" }],
    });
    const branch = new amplify.CfnBranch(this, "Main", {
      appId: app.attrAppId,
      branchName: "main",
      stage: "PRODUCTION",
      enableAutoBuild: false,
    });

    if (props.customDomain) {
      // "dawasaathi.kairx.dev" → domain "kairx.dev", prefix "dawasaathi". Only that subdomain is attached;
      // the apex and other subdomains are untouched.
      const [prefix, ...rest] = props.customDomain.split(".");
      const domain = new amplify.CfnDomain(this, "CustomDomain", {
        appId: app.attrAppId,
        domainName: rest.join("."),
        enableAutoSubDomain: false,
        // No certificateSettings: omitting it gives the Amplify-managed certificate. Passing
        // { certificateType: "AMPLIFY_MANAGED" } makes CloudFormation demand a custom cert ARN.
        subDomainSettings: [{ branchName: "main", prefix: prefix ?? "" }],
      });
      domain.addDependency(branch);
      this.customUrl = `https://${props.customDomain}`;
      new CfnOutput(scope, "CustomDomainUrl", { value: this.customUrl });
    }

    this.url = `https://main.${app.attrDefaultDomain}`;
    new CfnOutput(scope, "WebAppId", { value: app.attrAppId });
    new CfnOutput(scope, "WebUrl", { value: this.url });
  }
}
