import type {
  DialogueChoice,
  DialogueGraph,
  DialogueNode
} from "@vrmstage/project-schema";
import type { DialogueDisplayState } from "../EventBus.js";

export interface DialogueActionHandler {
  onDisplay: (state: DialogueDisplayState) => void;
  onCamera: (node: Extract<DialogueNode, { type: "camera" }>) => void;
  onAnim: (node: Extract<DialogueNode, { type: "anim" }>) => void;
  onEffect: (node: Extract<DialogueNode, { type: "effect" }>) => void;
  onPlayCinematic: (cinematicId: string, onDone: () => void) => void;
  onSwitchMode: (node: Extract<DialogueNode, { type: "switch_mode" }>) => void;
  onEnd?: () => void;
}

export interface BacklogEntry {
  speakerName: string;
  text: string;
}

/**
 * Deterministic visual novel dialogue graph runner.
 */
export class DialogueRunner {
  private graph: DialogueGraph | null = null;
  private index = -1;
  private active = false;
  private waitingForChoice = false;
  private waitingForCinematic = false;
  private backlog: BacklogEntry[] = [];
  private handler: DialogueActionHandler;

  constructor(handler: DialogueActionHandler) {
    this.handler = handler;
  }

  getBacklog(): BacklogEntry[] {
    return [...this.backlog];
  }

  isActive(): boolean {
    return this.active;
  }

  start(graph: DialogueGraph, startNodeId?: string): void {
    this.graph = graph;
    this.active = true;
    this.waitingForChoice = false;
    this.waitingForCinematic = false;
    this.backlog = [];

    if (startNodeId) {
      const idx = graph.nodes.findIndex((n) => n.id === startNodeId);
      this.index = idx >= 0 ? idx - 1 : -1;
    } else {
      this.index = -1;
    }
    this.next();
  }

  stop(): void {
    this.active = false;
    this.waitingForChoice = false;
    this.waitingForCinematic = false;
    this.handler.onDisplay({
      active: false,
      speakerName: "",
      text: "",
      choices: []
    });
  }

  next(): void {
    if (!this.active || !this.graph || this.waitingForChoice || this.waitingForCinematic) {
      return;
    }

    let guard = 0;
    while (guard++ < 64) {
      this.index++;
      if (this.index >= this.graph.nodes.length) {
        this.active = false;
        this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
        this.handler.onEnd?.();
        return;
      }

      const node = this.graph.nodes[this.index];
      switch (node.type) {
        case "say":
          this.backlog.push({ speakerName: node.speakerName, text: node.text });
          if (node.speakerId && (node.animation || node.expression)) {
            this.handler.onAnim({
              id: `${node.id}_auto_anim`,
              type: "anim",
              characterId: node.speakerId,
              animation: node.animation ?? "talk",
              expression: node.expression
            });
          }
          this.handler.onDisplay({
            active: true,
            speakerName: node.speakerName,
            speakerId: node.speakerId,
            text: node.text,
            choices: []
          });
          return;

        case "choice":
          this.waitingForChoice = true;
          this.handler.onDisplay({
            active: true,
            speakerName: "",
            text: node.prompt ?? "Elige una opción:",
            choices: node.choices
          });
          return;

        case "camera":
          this.handler.onCamera(node);
          break;

        case "anim":
          this.handler.onAnim(node);
          break;

        case "effect":
          this.handler.onEffect(node);
          break;

        case "switch_mode":
          this.handler.onSwitchMode(node);
          if (node.mode === "third_person") {
            this.active = false;
            this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
            return;
          }
          break;

        case "play_cinematic":
          this.waitingForCinematic = true;
          this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
          this.handler.onPlayCinematic(node.cinematicId, () => {
            this.waitingForCinematic = false;
            if (this.active) this.next();
          });
          return;

        case "jump": {
          const targetIdx = this.graph.nodes.findIndex((n) => n.id === node.targetNodeId);
          if (targetIdx >= 0) {
            this.index = targetIdx - 1;
          }
          break;
        }
      }
    }
  }

  choose(choice: DialogueChoice): void {
    if (!this.active || !this.graph || !this.waitingForChoice) return;
    this.waitingForChoice = false;

    if (choice.switchMode) {
      this.handler.onSwitchMode({
        id: `${choice.id}_mode`,
        type: "switch_mode",
        mode: choice.switchMode
      });
      if (choice.switchMode === "third_person") {
        this.stop();
        return;
      }
    }

    if (choice.targetCinematicId) {
      this.waitingForCinematic = true;
      this.handler.onDisplay({ active: false, speakerName: "", text: "", choices: [] });
      this.handler.onPlayCinematic(choice.targetCinematicId, () => {
        this.waitingForCinematic = false;
        if (this.active) this.next();
      });
      return;
    }

    if (choice.targetNodeId) {
      const idx = this.graph.nodes.findIndex((n) => n.id === choice.targetNodeId);
      if (idx >= 0) {
        this.index = idx - 1;
      }
    }

    this.next();
  }
}
