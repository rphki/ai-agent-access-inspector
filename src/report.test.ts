import { reportState } from "./report";
import { LINUX_BASIC, MALFORMED, NO_CONFIG, NOT_DETECTED } from "./test/fixtures";

describe("reportState", () => {
  it("recognises the scan states", () => {
    expect(reportState(NOT_DETECTED.report).kind).toBe("noAgent");
    expect(reportState(NO_CONFIG.report)).toMatchObject({ kind: "noConfig", emptyAgents: ["Claude Code"] });
    expect(reportState(LINUX_BASIC.report)).toMatchObject({ kind: "completed", partial: false });
  });

  it("reports unreadable and invalid configuration as partial", () => {
    const state = reportState(MALFORMED.report);
    expect(state.partial).toBe(true);
    expect(state.unreadable).toHaveLength(1);
    expect(state.invalid.length).toBeGreaterThan(1);
  });
});
