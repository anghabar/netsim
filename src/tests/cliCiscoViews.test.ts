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

  it("stores ip route typed at the console with the IOS distance", async () => {
    const built = buildLab(readLab("nat-pat-small-office"));
    const out = await typeCommands(built, "R1", [
      "enable",
      "configure terminal",
      "ip route 198.51.100.0 255.255.255.0 203.0.113.10",
      "ip route 192.0.2.128 255.255.255.128 203.0.113.10 5",
      "ip route 192.0.2.128 255.255.255.128 203.0.113.10 7",
      "end",
      "show running-config",
    ]);
    const text = out.join("\n");
    expect(text).not.toMatch(/Usage|Unrecognized/);
    const statics = built.devices.find((d) => d.hostname === "R1")!.routingTable!.filter((r) => r.proto === "Static");
    expect(statics.map((r) => [r.destination, r.pre])).toEqual([["198.51.100.0", 1], ["192.0.2.128", 7]]);
    expect(out).toContain("ip route 198.51.100.0 255.255.255.0 203.0.113.10");
    expect(out).toContain("ip route 192.0.2.128 255.255.255.128 203.0.113.10 7");
  });
});
