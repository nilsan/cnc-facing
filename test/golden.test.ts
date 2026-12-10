/**
 * The golden test: our motion must match the reference facing script's, exactly.
 *
 * The fixture is that script's real output for 80 x 60 x 0.3 in MDF, the job
 * this machine has run successfully. Diffing against it pins down the path, the
 * coordinate convention, the feed words and the G1-not-G0 stepover all at once,
 * and it is the test that would catch a "harmless" refactor of facing.ts.
 *
 * Only the MOTION is compared, not the whole file. The header differs on purpose
 * -- different CAM id, tool suffix, material name, a real time estimate instead
 * of the script's cutting-length approximation, and a thumbnail the script never
 * emitted. Those are choices; the motion is not. The structural properties of
 * the header (field order, CRLF, one-line tool change) are asserted separately
 * in mkr.test.ts and gcode.test.ts rather than frozen into a byte diff that
 * would have to be regenerated every time a comment changes.
 */

import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildJob, modalise } from "../src/gcode.ts";

const FIXTURE = "test/fixtures/reference-facing-80x60x0.3.nc";

/** Motion and modal lines: everything that is not a comment or a blank. */
function motion(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith(";") && !l.startsWith("("));
}

describe("golden: reference script 80 x 60 x 0.3 MDF", () => {
  const reference = motion(readFileSync(FIXTURE, "latin1"));
  const built = buildJob(
    // The script only knows X; the app's default moved to serpentine-y in 0.9.0.
    { width: 80, height: 60, depth: 0.3, material: "mdf", stepover: 0.45, pattern: "serpentine-x" },
    { thumbnail: false },
  );
  if (!built.ok) throw new Error(JSON.stringify(built.refusals));
  const ours = motion(built.gcode);

  test("the fixture is the proven file, not something we generated", () => {
    // 41 passes at 1.43mm stepover -- the numbers the script printed when it ran.
    expect(reference.filter((l) => l.startsWith("G1 X")).length).toBe(41);
  });

  test("every motion line is identical, once the repeated G words are dropped", () => {
    // The script writes a G word on every line; since 0.10.0 this app writes
    // modal motion (see modalise). The script also changes to T1; this app
    // changes to the bit's inventory number, T32 (materials.ts, Tool.number).
    // Nothing else may differ.
    expect(ours).toEqual(modalise(reference).map((l) => (l === "T1 M6" ? "T32 M6" : l)));
  });

  test("and there are no extra or missing lines", () => {
    expect(ours.length).toBe(reference.length);
  });
});
