#!/usr/bin/env bun
import { App } from "aws-cdk-lib";
import { DawaSaathiStack } from "../lib/stack";

const app = new App();

new DawaSaathiStack(app, "DawaSaathiStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: "ap-southeast-2",
  },
});
