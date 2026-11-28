import { describe, it, expect } from "bun:test";
import { App } from "aws-cdk-lib";
import { Template } from "aws-cdk-lib/assertions";
import { DawaSaathiStack } from "../lib/stack";

describe("DawaSaathiStack", () => {
  it("synthesizes", () => {
    const app = new App();
    const stack = new DawaSaathiStack(app, "TestStack", {
      env: { account: "123456789012", region: "ap-southeast-2" },
    });
    const template = Template.fromStack(stack).toJSON();
    expect(typeof template).toBe("object");
    expect(template).not.toBeNull();
  });
});
