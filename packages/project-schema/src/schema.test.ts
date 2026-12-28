import { describe, expect, it } from "vitest";
import { createSampleProject } from "./sampleProject.js";
import { parseStoryDSL, serializeStoryDSL } from "./dsl.js";
import { validateProject } from "./validate.js";

describe("@vrmstage/project-schema", () => {
  it("validates the built-in sample project with zero errors", () => {
    const project = createSampleProject();
    const issues = validateProject(project);
    expect(issues.filter((i) => i.severity === "error")).toHaveLength(0);
  });

  it("detects broken jump and cinematic references", () => {
    const project = createSampleProject();
    project.dialogues[0].nodes.push({
      id: "broken_jump",
      type: "jump",
      targetNodeId: "does_not_exist"
    });
    const issues = validateProject(project);
    expect(issues.some((i) => i.severity === "error" && i.message.includes("does_not_exist"))).toBe(true);
  });

  it("round-trips a dialogue graph through VRMStory DSL cleanly", () => {
    const project = createSampleProject();
    const original = project.dialogues[0];
    const dslText = serializeStoryDSL(original);
    const parsed = parseStoryDSL(dslText, original.id, original.name);

    expect(parsed.errors).toHaveLength(0);
    expect(parsed.graph.nodes).toHaveLength(original.nodes.length);
    expect(parsed.graph.nodes[1]).toMatchObject({
      type: "say",
      speakerName: "Hana",
      expression: "happy",
      animation: "wave"
    });
    expect(parsed.graph.nodes[3]).toMatchObject({
      type: "choice"
    });
  });

  it("reports line-accurate syntax errors in DSL", () => {
    const badDsl = `
Hana [happy]: "Todo bien aquí"
@unknowncmd foo=bar
linea sin formato
`;
    const parsed = parseStoryDSL(badDsl);
    expect(parsed.errors).toHaveLength(2);
    expect(parsed.errors[0].line).toBe(3);
    expect(parsed.errors[1].line).toBe(4);
  });
});
