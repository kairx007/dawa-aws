import { describe, expect, it } from "bun:test";
import { App } from "aws-cdk-lib";
import { Match, Template } from "aws-cdk-lib/assertions";
import { DawaSaathiStack } from "../lib/stack";

const synth = (context: Record<string, unknown> = {}): Template => {
  // Skip esbuild bundling in unit tests; `cdk synth` still bundles for real.
  const app = new App({ context: { "aws:cdk:bundling-stacks": [], ...context } });
  const stack = new DawaSaathiStack(app, "TestStack", {
    env: { account: "123456789012", region: "ap-southeast-2" },
  });
  return Template.fromStack(stack);
};

describe("DawaSaathiStack", () => {
  const t = synth({ alertEmail: "alerts@example.com" });

  it("bucket blocks public access, encrypts, and expires rx-images/ and audio/ after 1 day", () => {
    t.hasResourceProperties("AWS::S3::Bucket", {
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [{ ServerSideEncryptionByDefault: { SSEAlgorithm: "AES256" } }],
      },
      LifecycleConfiguration: {
        Rules: Match.arrayWith([
          Match.objectLike({ Prefix: "rx-images/", ExpirationInDays: 1, Status: "Enabled" }),
          Match.objectLike({ Prefix: "audio/", ExpirationInDays: 1, Status: "Enabled" }),
        ]),
      },
      CorsConfiguration: {
        CorsRules: [
          Match.objectLike({ AllowedMethods: ["PUT", "GET"], AllowedOrigins: Match.arrayWith(["http://localhost:3000"]) }),
        ],
      },
    });
  });

  it("bucket policy enforces SSL", () => {
    t.hasResourceProperties("AWS::S3::BucketPolicy", {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({ Effect: "Deny", Condition: { Bool: { "aws:SecureTransport": "false" } } }),
        ]),
      },
    });
  });

  it("table is on-demand with PK/SK, GSI1, GSI2 and TTL on ttl", () => {
    t.hasResourceProperties("AWS::DynamoDB::GlobalTable", {
      TableName: "DawaSaathiTable",
      BillingMode: "PAY_PER_REQUEST",
      KeySchema: [
        { AttributeName: "PK", KeyType: "HASH" },
        { AttributeName: "SK", KeyType: "RANGE" },
      ],
      TimeToLiveSpecification: { AttributeName: "ttl", Enabled: true },
      GlobalSecondaryIndexes: Match.arrayWith([
        Match.objectLike({ IndexName: "GSI1", Projection: { ProjectionType: "ALL" } }),
        Match.objectLike({ IndexName: "GSI2", Projection: { ProjectionType: "ALL" } }),
      ]),
    });
  });

  it("health lambda uses Node 22 on ARM64 with X-Ray and common env", () => {
    t.hasResourceProperties("AWS::Lambda::Function", {
      Runtime: "nodejs22.x",
      Architectures: ["arm64"],
      MemorySize: 512,
      Timeout: 15,
      TracingConfig: { Mode: "Active" },
      Environment: {
        Variables: Match.objectLike({
          POWERTOOLS_SERVICE_NAME: "dawa-saathi",
          POWERTOOLS_METRICS_NAMESPACE: "DawaSaathi",
          ALLOWED_ORIGIN: Match.anyValue(),
          TABLE_NAME: Match.anyValue(),
          BUCKET_NAME: Match.anyValue(),
        }),
      },
    });
    t.hasResourceProperties("AWS::Logs::LogGroup", { RetentionInDays: 7 });
  });

  it("API stage v1 throttles at 5 rps / burst 10 with tracing and metrics", () => {
    t.hasResourceProperties("AWS::ApiGateway::RestApi", { Name: "dawa-saathi-api" });
    t.hasResourceProperties("AWS::ApiGateway::Stage", {
      StageName: "v1",
      TracingEnabled: true,
      MethodSettings: [
        Match.objectLike({ ThrottlingRateLimit: 5, ThrottlingBurstLimit: 10, MetricsEnabled: true }),
      ],
    });
    t.hasResourceProperties("AWS::ApiGateway::Resource", { PathPart: "health" });
    t.hasResourceProperties("AWS::ApiGateway::Method", { HttpMethod: "GET" });
  });

  it("$20 monthly budget alerts at 50% and 100% ACTUAL", () => {
    t.hasResourceProperties("AWS::Budgets::Budget", {
      Budget: { BudgetType: "COST", TimeUnit: "MONTHLY", BudgetLimit: { Amount: 20, Unit: "USD" } },
      NotificationsWithSubscribers: [
        Match.objectLike({ Notification: Match.objectLike({ Threshold: 50, NotificationType: "ACTUAL" }) }),
        Match.objectLike({ Notification: Match.objectLike({ Threshold: 100, NotificationType: "ACTUAL" }) }),
      ],
    });
  });

  it("exports ApiUrl, BucketName and TableName", () => {
    const outputs = Object.keys(t.findOutputs("*"));
    expect(outputs).toEqual(expect.arrayContaining(["BucketName", "TableName"]));
    expect(outputs.some((o) => o.startsWith("ApiUrl") || o === "ApiUrl")).toBe(true);
  });

  it("etl-loader: 1024 MB / 5 min, BatchWriteItem only, reads raw-data/* only", () => {
    t.hasResourceProperties("AWS::Lambda::Function", { MemorySize: 1024, Timeout: 300, Runtime: "nodejs22.x" });
    const policies = Object.values(t.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    const etl = policies.find((p) => p.includes("dynamodb:BatchWriteItem"));
    expect(etl).toBeDefined();
    expect(etl).not.toContain("dynamodb:PutItem");
    expect(etl).not.toContain("dynamodb:DeleteItem");
    expect(etl).toContain("/raw-data/*");
    expect(etl).not.toContain("s3:PutObject");
  });

  it("weekly schedule Sunday 03:00 Asia/Kolkata invokes etl-loader", () => {
    t.hasResourceProperties("AWS::Scheduler::Schedule", {
      ScheduleExpression: "cron(0 3 ? * SUN *)",
      ScheduleExpressionTimezone: "Asia/Kolkata",
      State: "ENABLED",
    });
  });

  it("extract (bedrock default): guardrail, 1024 MB / 25 s, scoped Bedrock IAM", () => {
    t.hasResourceProperties("AWS::Bedrock::Guardrail", {
      Name: "dawa-saathi-guardrail",
      TopicPolicyConfig: { TopicsConfig: [Match.objectLike({ Name: "MedicalAdvice", Type: "DENY" })] },
      SensitiveInformationPolicyConfig: {
        PiiEntitiesConfig: [
          { Type: "NAME", Action: "ANONYMIZE" },
          { Type: "PHONE", Action: "ANONYMIZE" },
          { Type: "EMAIL", Action: "ANONYMIZE" },
        ],
      },
    });
    t.resourceCountIs("AWS::Bedrock::GuardrailVersion", 1);
    t.hasResourceProperties("AWS::Lambda::Function", {
      MemorySize: 1024,
      Timeout: 25,
      Environment: {
        Variables: Match.objectLike({ EXTRACT_PROVIDER: "bedrock", BEDROCK_MODEL_ID: "au.anthropic.claude-sonnet-5-5" }),
      },
    });
    const policy = Object.values(t.findResources("AWS::IAM::Policy"))
      .map((p) => JSON.stringify(p))
      .find((p) => p.includes("bedrock:InvokeModel"));
    expect(policy).toContain("inference-profile/au.anthropic.claude-sonnet-5-5");
    expect(policy).toContain("bedrock:ApplyGuardrail");
    expect(policy).toContain("/rx-images/*");
    expect(policy).not.toContain("ssm:GetParameter");
  });

  it("extract (groq): no guardrail, only the SSM key parameter", () => {
    const g = synth({ extractProvider: "groq" });
    g.resourceCountIs("AWS::Bedrock::Guardrail", 0);
    g.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: Match.objectLike({
          EXTRACT_PROVIDER: "groq",
          GROQ_MODEL_ID: "qwen/qwen3.8-27b",
          GROQ_API_KEY_PARAM: "/dawa-saathi/groq-api-key",
        }),
      },
    });
    const policies = Object.values(g.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    const policy = policies.find((p) => p.includes("ssm:GetParameter"));
    expect(policy).toContain("parameter/dawa-saathi/groq-api-key");
    expect(policies.some((p) => p.includes("bedrock:"))).toBe(false);
  });

  it("match-price: only Query (table + GSI2) and PutItem", () => {
    const policy = Object.values(t.findResources("AWS::IAM::Policy"))
      .map((p) => JSON.stringify(p))
      .find((p) => p.includes("dynamodb:PutItem"));
    expect(policy).toBeDefined();
    expect(policy).toContain("dynamodb:Query");
    expect(policy).toContain("/index/GSI2");
    for (const forbidden of ["dynamodb:Scan", "dynamodb:DeleteItem", "dynamodb:UpdateItem", "dynamodb:BatchWriteItem", "s3:"])
      expect(policy).not.toContain(forbidden);
  });

  it("workflow: Express state machine, logs ALL without execution data, tracing, 27 s timeout", () => {
    t.hasResourceProperties("AWS::StepFunctions::StateMachine", {
      StateMachineName: "dawa-saathi-scan",
      StateMachineType: "EXPRESS",
      TracingConfiguration: { Enabled: true },
      LoggingConfiguration: Match.objectLike({ Level: "ALL", IncludeExecutionData: false }),
    });
    const sm = Object.values(t.findResources("AWS::StepFunctions::StateMachine"))[0] as { Properties: { DefinitionString: unknown } };
    const def = JSON.stringify(sm.Properties.DefinitionString);
    for (const s of ["HasItems?", "UseConfirmedItems", "UNREADABLE_IMAGE", "UnreadableImageError", "WithoutAudio", "TimeoutSeconds\\\":27"])
      expect(def).toContain(s);
  });

  it("workflow: POST /scans → scan-start (28 s) with StartSyncExecution on the one state machine", () => {
    t.hasResourceProperties("AWS::ApiGateway::Resource", { PathPart: "scans" });
    t.hasResourceProperties("AWS::ApiGateway::Method", { HttpMethod: "POST" });
    t.hasResourceProperties("AWS::Lambda::Function", {
      Timeout: 28,
      Environment: { Variables: Match.objectLike({ STATE_MACHINE_ARN: Match.anyValue() }) },
    });
    const policies = Object.values(t.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    const start = policies.find((p) => p.includes("states:StartSyncExecution"));
    expect(start).toBeDefined();
    expect(start).toContain("ScanStateMachine");
  });

  it("workflow: speak has Polly + audio/* only, no Translate", () => {
    const policies = Object.values(t.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    const speak = policies.find((p) => p.includes("polly:SynthesizeSpeech"));
    expect(speak).toBeDefined();
    expect(speak).toContain("/audio/*");
    expect(speak).not.toContain("rx-images");
    expect(policies.some((p) => p.includes("translate:"))).toBe(false);
  });

  it("upload-url: only s3:PutObject on rx-images/*", () => {
    t.hasResourceProperties("AWS::ApiGateway::Resource", { PathPart: "uploads" });
    const policies = Object.values(t.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    const upload = policies.find((p) => p.includes("s3:PutObject") && p.includes("/rx-images/*") && !p.includes("s3:GetObject"));
    expect(upload).toBeDefined();
    for (const forbidden of ["s3:PutObjectTagging", "s3:PutObjectRetention", "s3:DeleteObject", "dynamodb:"]) expect(upload).not.toContain(forbidden);
  });

  it("kendras: GET route, Query only", () => {
    t.hasResourceProperties("AWS::ApiGateway::Resource", { PathPart: "kendras" });
    t.hasResourceProperties("AWS::ApiGateway::Method", { HttpMethod: "GET" });
    const policies = Object.values(t.findResources("AWS::IAM::Policy")).map((p) => JSON.stringify(p));
    const readOnly = policies.filter((p) => p.includes("dynamodb:Query") && !p.includes("dynamodb:PutItem") && !p.includes("BatchWriteItem"));
    expect(readOnly.length).toBeGreaterThanOrEqual(1);
  });

  it("rejects a base Bedrock model ID", () => {
    expect(() => synth({ bedrockModelId: "anthropic.claude-sonnet-5-5" })).toThrow(/inference profile/);
  });

  it("accepts allowedOrigins as a JSON string from the CLI and always adds the Amplify URL", () => {
    const t2 = synth({ allowedOrigins: '["https://example.amplifyapp.com"]' });
    const env = JSON.stringify(t2.findResources("AWS::Lambda::Function"));
    expect(env).toContain("https://example.amplifyapp.com,https://main.");
  });

  it("hosting: Amplify WEB app with a main PRODUCTION branch, URL in CORS", () => {
    t.hasResourceProperties("AWS::Amplify::App", { Name: "dawa-saathi-web", Platform: "WEB" });
    t.hasResourceProperties("AWS::Amplify::Branch", { BranchName: "main", Stage: "PRODUCTION", EnableAutoBuild: false });
    const bucket = JSON.stringify(t.findResources("AWS::S3::Bucket"));
    expect(bucket).toContain("https://main.");
    expect(Object.keys(t.findOutputs("*"))).toEqual(expect.arrayContaining(["WebAppId", "WebUrl"]));
  });

  it("custom domain: subdomain-only association, managed cert, origin allowed", () => {
    const d = synth({ customDomain: "dawasaathi.kairx.dev" });
    d.hasResourceProperties("AWS::Amplify::Domain", {
      DomainName: "kairx.dev",
      EnableAutoSubDomain: false,
      CertificateSettings: { CertificateType: "AMPLIFY_MANAGED" },
      SubDomainSettings: [{ BranchName: "main", Prefix: "dawasaathi" }],
    });
    expect(JSON.stringify(d.findResources("AWS::S3::Bucket"))).toContain("https://dawasaathi.kairx.dev");
    t.resourceCountIs("AWS::Amplify::Domain", 0); // off unless the context is set
    expect(() => synth({ customDomain: "kairx" })).toThrow();
  });

  it("rejects invalid origins", () => {
    expect(() => synth({ allowedOrigins: '["not a url"]' })).toThrow();
  });
});
