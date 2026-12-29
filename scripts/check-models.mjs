// Run with the pinned aws-sdk-go-v2 checkout's codegen/sdk-codegen/aws-models directory.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";

const operations = [
  ["lambda", "GetFunction", 66],
  ["s3", "ListObjectsV2", 25],
  ["dynamodb", "GetItem", 45],
  ["secrets-manager", "GetSecretValue", 44],
  ["sts", "GetCallerIdentity", 44],
  ["ec2", "DescribeInstances", 49],
  ["cloudwatch", "ListMetrics", 22],
];

const lines = [];
for (const [file, operation, expected] of operations) {
  const { shapes } = JSON.parse(readFileSync(join(process.argv[2], file + ".json"), "utf8"));
  const [id, service] = Object.entries(shapes).find(([, shape]) => shape.type === "service");
  const operationId = id.split("#")[0] + "#" + operation;
  assert.equal(shapes[operationId].type, "operation");
  const name = service.traits["aws.auth#sigv4"].name;
  const cases = [];
  for (const { params, expect } of service.traits["smithy.rules#endpointTests"].testCases) {
    if (!params?.Region) continue;
    const pairs = Object.entries(params).map(([k, v]) => [k, String(v)]);
    cases.push({ ...Object.fromEntries(pairs), expected: expect.endpoint?.url ?? "" });
  }
  lines.push([id, name, expected, JSON.stringify(cases)].join("\t"));
}

const path = resolve("target/model-cases.tsv");
mkdirSync("target", { recursive: true });
writeFileSync(path, lines.join("\n"));
execFileSync("emela", ["run", "src/models.emel"], {
  cwd: "examples/consumer", env: { ...process.env, MODEL_CASES: path }, stdio: "inherit",
});
for (const [file, operation, expected] of operations) console.log(file, operation, expected);
