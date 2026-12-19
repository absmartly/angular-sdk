import * as fs from "fs";
import * as path from "path";
import * as ts from "typescript";

const root = path.resolve(__dirname, "..");

describe("tsconfig.spec.json", () => {
  it("includes every spec, so npm run typecheck checks them", () => {
    const parsed = ts.getParsedCommandLineOfConfigFile(
      path.join(root, "tsconfig.spec.json"),
      {},
      {
        ...ts.sys,
        onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
          throw new Error(
            ts.flattenDiagnosticMessageText(diagnostic.messageText, "\n"),
          );
        },
      },
    );
    const specs = fs
      .readdirSync(path.join(root, "tests"))
      .filter((file) => file.endsWith(".spec.ts"))
      .map((file) => path.join(root, "tests", file).replace(/\\/g, "/"));

    expect(parsed?.errors).toEqual([]);
    expect(specs.length).toBeGreaterThan(0);
    expect(parsed?.fileNames).toEqual(expect.arrayContaining(specs));
  });

  it("is the config npm run typecheck uses", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(root, "package.json"), "utf8"),
    );
    expect(pkg.scripts.typecheck).toBe("tsc -p tsconfig.spec.json --noEmit");
  });
});
