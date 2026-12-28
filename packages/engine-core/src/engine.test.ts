import { describe, expect, it, vi } from "vitest";
import * as THREE from "three";
import { createSampleProject } from "@vrmstage/project-schema";
import { DialogueRunner } from "./dialogue/DialogueRunner.js";
import { CinematicPlayer } from "./cinematics/CinematicPlayer.js";
import { AccessorySpringSolver, SimplePhysicsWorld } from "./physics/PhysicsWorld.js";

describe("@vrmstage/engine-core", () => {
  it("runs dialogue sequences, handles choices, and tracks backlog", () => {
    const project = createSampleProject();
    const displays: string[] = [];
    const modes: string[] = [];
    const effects: string[] = [];

    const runner = new DialogueRunner({
      onDisplay: (state) => {
        if (state.active) displays.push(state.text);
      },
      onCamera: vi.fn(),
      onAnim: vi.fn(),
      onEffect: (node) => {
        if (node.lightPreset) effects.push(node.lightPreset);
      },
      onPlayCinematic: (_id, done) => done(),
      onSwitchMode: (node) => modes.push(node.mode)
    });

    runner.start(project.dialogues[0]);
    expect(displays).toHaveLength(1);
    expect(displays[0]).toContain("Bienvenido a VRMStage");

    runner.next();
    expect(displays).toHaveLength(2);

    // Advance into choice node
    runner.next();
    expect(displays).toHaveLength(3);

    // Pick option 3 -> jumps to neon_path
    const choiceNode = project.dialogues[0].nodes.find((n) => n.type === "choice");
    expect(choiceNode?.type).toBe("choice");
    if (choiceNode?.type === "choice") {
      runner.choose(choiceNode.choices[2]);
    }
    expect(effects).toContain("neon_night");
    expect(runner.getBacklog().length).toBeGreaterThanOrEqual(3);
  });

  it("chains cinematic steps sequentially and fires parallel steps together", () => {
    const project = createSampleProject();
    const executed: string[] = [];
    let completedId: string | null = null;

    const player = new CinematicPlayer({
      onStepExecute: (step) => executed.push(step.id),
      onComplete: (id) => {
        completedId = id;
      }
    });

    player.play(project.cinematics[0]);
    expect(executed).toEqual(["step_1"]);

    // Advance through all steps
    for (let i = 0; i < 40; i++) {
      player.update(0.5);
    }

    expect(executed).toEqual(["step_1", "step_2", "step_3", "step_4", "step_5", "step_6"]);
    expect(completedId).toBe("cine_showcase");
    expect(player.isPlaying()).toBe(false);
  });

  it("simulates gravity, stage bounds, and spring accessory physics", () => {
    const world = new SimplePhysicsWorld();
    const body = {
      position: new THREE.Vector3(20, 2, 0),
      velocity: new THREE.Vector3(0, 0, 0),
      grounded: false,
      radius: 0.35
    };
    for (let i = 0; i < 60; i++) {
      world.stepCharacter(body, 1 / 60);
    }
    expect(body.grounded).toBe(true);
    expect(body.position.y).toBe(0);
    expect(body.position.x).toBeLessThanOrEqual(12);

    const solver = new AccessorySpringSolver();
    const pivot = new THREE.Group();
    const base = new THREE.Euler(0, 0, 0);
    const wind = new THREE.Vector3(1.5, 0, 0.5);
    solver.step(
      pivot,
      base,
      { enabled: true, stiffness: 12, damping: 3, gravityScale: 0.5, windScale: 1, maxAngleDeg: 35 },
      wind,
      0.016
    );
    expect(Math.abs(pivot.rotation.x) + Math.abs(pivot.rotation.z)).toBeGreaterThan(0);
  });
});
