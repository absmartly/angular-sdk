import * as path from "path";
import * as ts from "typescript";

describe("tsconfig.spec.json", () => {
  it("includes the specs, so npm run typecheck checks them", () => {
    const root = path.resolve(__dirname, "..");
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

    expect(parsed?.errors).toEqual([]);
    expect(parsed?.fileNames).toContain(
      path.join(root, "tests/absmartly.service.spec.ts").replace(/\\/g, "/"),
    );
  });
});
