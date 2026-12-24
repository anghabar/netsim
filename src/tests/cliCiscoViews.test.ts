import { describe, expect, it } from "vitest";
import { buildLab, readLab, typeCommands } from "./features/guided-labs/fixtures";

describe("Cisco views", () => {
  it("accepts enable, goes up one level with exit and all the way with end", async () => {
    const built = buildLab(readLab("nat-pat-small-office"));
    const r1 = () => built.devices.find((d) => d.hostname === "R1")!;
    const out = await typeCommands(built, "R1", ["enable", "configure terminal", "interface GE0/0/0"]);
    expect(out.join("\n")).not.toMatch(/Unrecognized/);
    expect(r1().cliState.view).toBe("interface-view");
    await typeCommands(built, "R1", ["exit"]);
    expect(r1().cliState.view).toBe("system-view");
    await typeCommands(built, "R1", ["exit"]);
    expect(r1().cliState.view).toBe("user-view");
    await typeCommands(built, "R1", ["configure terminal", "interface GE0/0/0", "end"]);
    expect(r1().cliState.view).toBe("user-view");
  });
});
