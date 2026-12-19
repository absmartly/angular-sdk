import { describe, expect, it } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const yaml = require("js-yaml") as { load: (text: string) => unknown };

type Step = Record<string, unknown> & {
  name: string;
  if?: string;
  run?: string;
};
type Workflow = {
  jobs: {
    test: Record<string, unknown> & {
      strategy: Record<string, unknown>;
      steps: Step[];
    };
  };
};

// CI must build against the newest javascript-sdk as well as the locked one:
// ^1.13.0 resolves to the newest for consumers, and a type change there is
// what broke getUnit().
const workflow = yaml.load(
  fs.readFileSync(
    path.join(__dirname, "..", ".github", "workflows", "ci.yml"),
    "utf8",
  ),
) as Workflow;
const job = workflow.jobs.test;
const step = (name: string) => {
  const found = job.steps.find((s) => s.name === name);
  if (!found) throw new Error(`no step named ${name}`);
  return found;
};
const stepIndex = (name: string) => job.steps.indexOf(step(name));

describe("ci.yml", () => {
  it("runs every Node version against the locked and the latest javascript-sdk", () => {
    // Exact equality, so an include, exclude or extra axis also fails.
    expect(job.strategy).toEqual({
      matrix: {
        "node-version": ["22", "24"],
        "javascript-sdk": ["lockfile", "latest"],
      },
    });
    expect(job.if).toBeUndefined();
    expect(job["continue-on-error"]).toBeUndefined();
  });

  it("installs the latest javascript-sdk only in its lane, without touching the lockfile", () => {
    expect(step("Install latest @absmartly/javascript-sdk")).toEqual({
      name: "Install latest @absmartly/javascript-sdk",
      if: "matrix.javascript-sdk == 'latest'",
      run: [
        'expected="$(npm view @absmartly/javascript-sdk@latest version)"',
        'npm install --no-save --ignore-scripts "@absmartly/javascript-sdk@$expected"',
        "git diff --exit-code package.json package-lock.json",
        `installed="$(node -p "require('@absmartly/javascript-sdk/package.json').version")"`,
        'echo "latest: $expected, installed: $installed"',
        'test "$installed" = "$expected"',
        "",
      ].join("\n"),
    });
    expect(stepIndex("Install latest @absmartly/javascript-sdk")).toBe(
      stepIndex("Install dependencies") + 1,
    );
  });

  it("typechecks, tests and builds in every lane, after the javascript-sdk is installed", () => {
    // Exact equality, so an if: or continue-on-error that skips a step fails.
    expect(step("Typecheck")).toEqual({
      name: "Typecheck",
      run: "npm run typecheck",
    });
    expect(step("Test")).toEqual({ name: "Test", run: "npm test" });
    expect(step("Build")).toEqual({ name: "Build", run: "npm run build" });
    const installed = stepIndex("Install latest @absmartly/javascript-sdk");
    for (const name of ["Typecheck", "Test", "Build"]) {
      expect(stepIndex(name)).toBeGreaterThan(installed);
    }
  });
});
