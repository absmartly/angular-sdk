import { describe, expect, it } from "@jest/globals";
import * as fs from "fs";
import * as path from "path";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const yaml = require("js-yaml") as { load: (text: string) => unknown };

type Step = { name: string; if?: string; run?: string };
type Workflow = {
  jobs: {
    test: {
      strategy: { matrix: Record<string, string[]> };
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
    expect(job.strategy.matrix["javascript-sdk"]).toEqual([
      "lockfile",
      "latest",
    ]);
  });

  it("installs the latest javascript-sdk only in its lane, without touching the lockfile", () => {
    const latest = step("Install latest @absmartly/javascript-sdk");
    expect(latest.if).toBe("matrix.javascript-sdk == 'latest'");
    expect(latest.run?.trim().split("\n")).toEqual([
      "npm install --no-save --ignore-scripts @absmartly/javascript-sdk@latest",
      "git diff --exit-code package.json package-lock.json",
      'expected="$(npm view @absmartly/javascript-sdk@latest version)"',
      `installed="$(node -p "require('@absmartly/javascript-sdk/package.json').version")"`,
      'echo "latest: $expected, installed: $installed"',
      'test "$installed" = "$expected"',
    ]);
    expect(stepIndex("Install latest @absmartly/javascript-sdk")).toBe(
      stepIndex("Install dependencies") + 1,
    );
  });

  it("typechecks, tests and builds after the javascript-sdk is installed", () => {
    expect(step("Typecheck").run).toBe("npm run typecheck");
    expect(step("Test").run).toBe("npm test");
    expect(step("Build").run).toBe("npm run build");
    const installed = stepIndex("Install latest @absmartly/javascript-sdk");
    for (const name of ["Typecheck", "Test", "Build"]) {
      expect(stepIndex(name)).toBeGreaterThan(installed);
    }
  });
});
