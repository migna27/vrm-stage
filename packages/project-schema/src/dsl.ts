import type {
  BgmPresetId,
  CameraPresetName,
  ConditionOp,
  ControllerMode,
  DialogueGraph,
  DialogueNode,
  ExpressionPresetName,
  GameVariableValue,
  LightingPresetId,
  PropStateMode,
  SceneParticlePreset,
  ScreenFadeMode,
  SfxPresetId
} from "./types.js";

const VALID_PROP_STATES = new Set<PropStateMode>(["default", "open", "activated", "hidden"]);
const VALID_CAMERA_PRESETS = new Set<CameraPresetName>([
  "closeup",
  "medium",
  "wide",
  "over_shoulder",
  "custom"
]);

function parseScalarValue(raw: string): GameVariableValue {
  const unquoted = raw.replace(/^"(.*)"$/, "$1");
  if (unquoted === "true") return true;
  if (unquoted === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(unquoted)) return Number(unquoted);
  return unquoted;
}

export interface DslParseError {
  line: number;
  message: string;
}

export interface DslParseResult {
  graph: DialogueGraph;
  errors: DslParseError[];
}

function parseKeyValues(raw: string): Record<string, string> {
  const result: Record<string, string> = {};
  const regex = /(\w+)=("([^"]*)"|[^\s]+)/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    result[match[1]] = match[3] !== undefined ? match[3] : match[2];
  }
  return result;
}

/**
 * Parses VRMStory minimal DSL into a DialogueGraph.
 * Supports:
 *   # Comment
 *   label <id>:
 *   @camera preset=medium target=hana duration=1.0
 *   @light preset=anime_sunset
 *   @particles preset=sakura
 *   @effect fade=fade_black shake=0.3
 *   @anim hana clip=wave expression=happy
 *   @cinematic <cinematicId>
 *   @mode third_person [character=hana]
 *   @jump <nodeId>
 *   Speaker [expression]: "Dialogue line"
 *   choice:
 *     - "Option label" -> goto <nodeId> | cinematic <id> | mode <vn_stage|third_person>
 */
export function parseStoryDSL(
  text: string,
  graphId = "main_story",
  graphName = "Historia Principal"
): DslParseResult {
  const lines = text.split(/\r?\n/);
  const nodes: DialogueNode[] = [];
  const errors: DslParseError[] = [];
  let pendingLabel: string | undefined;
  let counter = 1;

  const nextId = (prefix: string) => {
    if (pendingLabel) {
      const id = pendingLabel;
      pendingLabel = undefined;
      return id;
    }
    return `${prefix}_${counter++}`;
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith("//")) {
      continue;
    }

    // Label line: `label intro:`
    const labelMatch = /^label\s+([a-zA-Z0-9_-]+)\s*:?$/.exec(trimmed);
    if (labelMatch) {
      pendingLabel = labelMatch[1];
      continue;
    }

    // Choice block
    if (/^choice\s*:$/i.test(trimmed)) {
      const choiceNodeId = nextId("choice");
      const choices: Extract<DialogueNode, { type: "choice" }>["choices"] = [];
      let j = i + 1;
      let choiceIdx = 1;
      while (j < lines.length) {
        const subTrimmed = lines[j].trim();
        if (!subTrimmed || subTrimmed.startsWith("#")) {
          j++;
          continue;
        }
        const optMatch = /^-\s*"([^"]+)"\s*->\s*(.+)$/.exec(subTrimmed);
        if (!optMatch) {
          break;
        }
        const label = optMatch[1];
        const action = optMatch[2].trim();
        const cid = `${choiceNodeId}_opt_${choiceIdx++}`;
        if (action.startsWith("goto ")) {
          choices.push({ id: cid, label, targetNodeId: action.slice(5).trim() });
        } else if (action.startsWith("cinematic ")) {
          choices.push({ id: cid, label, targetCinematicId: action.slice(10).trim() });
        } else if (action.startsWith("mode ")) {
          const mode = action.slice(5).trim() as ControllerMode;
          if (mode !== "vn_stage" && mode !== "third_person") {
            errors.push({ line: j + 1, message: `Modo inválido '${mode}'. Usa vn_stage o third_person.` });
          } else {
            choices.push({ id: cid, label, switchMode: mode });
          }
        } else {
          choices.push({ id: cid, label, targetNodeId: action });
        }
        j++;
      }
      if (choices.length === 0) {
        errors.push({ line: lineNum, message: 'Bloque choice: sin opciones (- "Texto" -> goto destino).' });
      } else {
        nodes.push({ id: choiceNodeId, type: "choice", choices });
      }
      i = j - 1;
      continue;
    }

    // Directive lines starting with @
    if (trimmed.startsWith("@")) {
      const spaceIdx = trimmed.indexOf(" ");
      const cmd = (spaceIdx === -1 ? trimmed.slice(1) : trimmed.slice(1, spaceIdx)).toLowerCase();
      const rest = spaceIdx === -1 ? "" : trimmed.slice(spaceIdx + 1).trim();
      const kv = parseKeyValues(rest);

      if (cmd === "camera") {
        const preset = (kv.preset ?? "medium") as CameraPresetName;
        const durationSec = kv.duration ? Number(kv.duration) : 0.9;
        nodes.push({
          id: nextId("cam"),
          type: "camera",
          shot: {
            preset,
            targetCharacterId: kv.target
          },
          durationSec: Number.isFinite(durationSec) ? durationSec : 0.9,
          easing: (kv.easing as "cut" | "easeInOut" | "linear") ?? "easeInOut"
        });
      } else if (cmd === "light") {
        nodes.push({
          id: nextId("fx"),
          type: "effect",
          lightPreset: (kv.preset ?? rest) as LightingPresetId
        });
      } else if (cmd === "particles") {
        nodes.push({
          id: nextId("fx"),
          type: "effect",
          sceneParticles: (kv.preset ?? rest) as SceneParticlePreset
        });
      } else if (cmd === "effect") {
        nodes.push({
          id: nextId("fx"),
          type: "effect",
          lightPreset: kv.light as LightingPresetId | undefined,
          sceneParticles: kv.particles as SceneParticlePreset | undefined,
          screenFade: kv.fade as ScreenFadeMode | undefined,
          cameraShake: kv.shake ? Number(kv.shake) : undefined
        });
      } else if (cmd === "anim") {
        const tokens = rest.split(/\s+/);
        const firstIsKv = tokens[0]?.includes("=");
        const characterId = firstIsKv ? (kv.character ?? kv.target ?? "hana") : tokens[0];
        nodes.push({
          id: nextId("anim"),
          type: "anim",
          characterId,
          animation: kv.clip ?? kv.anim ?? "idle",
          expression: kv.expression as ExpressionPresetName | undefined
        });
      } else if (cmd === "cinematic") {
        const cinematicId = kv.id ?? rest.split(/\s+/)[0];
        if (!cinematicId) {
          errors.push({ line: lineNum, message: "@cinematic requiere el ID de la cinemática." });
        } else {
          nodes.push({
            id: nextId("cine"),
            type: "play_cinematic",
            cinematicId
          });
        }
      } else if (cmd === "mode") {
        const tokens = rest.split(/\s+/);
        const mode = (kv.mode ?? tokens[0]) as ControllerMode;
        if (mode !== "vn_stage" && mode !== "third_person") {
          errors.push({ line: lineNum, message: `@mode inválido '${mode}'. Usa vn_stage o third_person.` });
        } else {
          nodes.push({
            id: nextId("mode"),
            type: "switch_mode",
            mode,
            characterId: kv.character
          });
        }
      } else if (cmd === "jump" || cmd === "goto") {
        const targetNodeId = rest.split(/\s+/)[0];
        if (!targetNodeId) {
          errors.push({ line: lineNum, message: "@jump requiere un destino." });
        } else {
          nodes.push({
            id: nextId("jump"),
            type: "jump",
            targetNodeId
          });
        }
      } else if (cmd === "set") {
        const m = /^([a-zA-Z0-9_]+)\s*=\s*(.+)$/.exec(rest);
        if (!m) {
          errors.push({ line: lineNum, message: 'Sintaxis esperada: @set variable = valor' });
        } else {
          nodes.push({
            id: nextId("var"),
            type: "set_var",
            variable: m[1],
            op: "set",
            value: parseScalarValue(m[2].trim())
          });
        }
      } else if (cmd === "add") {
        const m = /^([a-zA-Z0-9_]+)\s+(-?\d+(?:\.\d+)?)$/.exec(rest);
        if (!m) {
          errors.push({ line: lineNum, message: 'Sintaxis esperada: @add variable numero' });
        } else {
          nodes.push({
            id: nextId("var"),
            type: "set_var",
            variable: m[1],
            op: "add",
            value: Number(m[2])
          });
        }
      } else if (cmd === "if") {
        const m = /^([a-zA-Z0-9_:-]+)\s*(==|!=|>=|<=|>|<)\s*("[^"]*"|[^\s]+)\s+goto\s+([a-zA-Z0-9_-]+)(?:\s+else\s+([a-zA-Z0-9_-]+))?$/.exec(rest);
        if (!m) {
          errors.push({ line: lineNum, message: 'Sintaxis esperada: @if var == valor goto destino [else otro]' });
        } else {
          nodes.push({
            id: nextId("if"),
            type: "branch",
            condition: {
              variable: m[1],
              op: m[2] as ConditionOp,
              value: parseScalarValue(m[3])
            },
            trueNodeId: m[4],
            falseNodeId: m[5]
          });
        }
      } else if (cmd === "give_item" || cmd === "remove_item") {
        const tokens = rest.split(/\s+/).filter(Boolean);
        const firstIsKv = tokens[0]?.includes("=");
        const itemId = kv.id ?? kv.item ?? (firstIsKv ? undefined : tokens[0]);
        const qtyRaw = kv.qty ?? (!firstIsKv && tokens[1] && !tokens[1].includes("=") ? tokens[1] : undefined);
        const quantity = qtyRaw !== undefined ? Number(qtyRaw) : 1;
        if (!itemId) {
          errors.push({
            line: lineNum,
            message: `Sintaxis esperada: @${cmd} <itemId> [cantidad]`
          });
        } else if (!Number.isFinite(quantity) || quantity <= 0) {
          errors.push({
            line: lineNum,
            message: `La cantidad en @${cmd} debe ser un número positivo.`
          });
        } else {
          nodes.push({
            id: nextId("item"),
            type: "item",
            action: cmd === "give_item" ? "give" : "remove",
            itemId,
            quantity: Math.round(quantity)
          });
        }
      } else if (cmd === "quest") {
        const tokens = rest.split(/\s+/);
        const sub = tokens[0];
        const questId = tokens[1];
        const objectiveId = tokens[2];
        if (!questId || (sub !== "start" && sub !== "objective" && sub !== "complete")) {
          errors.push({
            line: lineNum,
            message: 'Sintaxis esperada: @quest start|complete <questId> o @quest objective <questId> <objId>'
          });
        } else if (sub === "objective" && !objectiveId) {
          errors.push({
            line: lineNum,
            message: "@quest objective requiere <questId> <objectiveId>."
          });
        } else {
          nodes.push({
            id: nextId("quest"),
            type: "quest",
            action: sub === "objective" ? "complete_objective" : sub,
            questId,
            objectiveId: sub === "objective" ? objectiveId : undefined
          });
        }
      } else if (cmd === "bgm") {
        const bgm = (kv.preset ?? rest.split(/\s+/)[0]) as BgmPresetId;
        if (!bgm) {
          errors.push({ line: lineNum, message: "Sintaxis esperada: @bgm <preset>" });
        } else {
          nodes.push({
            id: nextId("audio"),
            type: "audio",
            bgm
          });
        }
      } else if (cmd === "sfx") {
        const sfx = (kv.preset ?? rest.split(/\s+/)[0]) as SfxPresetId;
        if (!sfx) {
          errors.push({ line: lineNum, message: "Sintaxis esperada: @sfx <preset>" });
        } else {
          nodes.push({
            id: nextId("audio"),
            type: "audio",
            sfx
          });
        }
      } else if (cmd === "prop") {
        const tokens = rest.split(/\s+/).filter(Boolean);
        const firstIsKv = tokens[0]?.includes("=");
        const propId = kv.id ?? kv.prop ?? (firstIsKv ? undefined : tokens[0]);
        const stateRaw =
          kv.state ?? (!firstIsKv && tokens[1] && !tokens[1].includes("=") ? tokens[1] : undefined);
        if (!propId || !stateRaw || !VALID_PROP_STATES.has(stateRaw as PropStateMode)) {
          errors.push({
            line: lineNum,
            message:
              "Sintaxis esperada: @prop <propId> <default|open|activated|hidden>"
          });
        } else {
          nodes.push({
            id: nextId("prop"),
            type: "prop_state",
            propId,
            state: stateRaw as PropStateMode
          });
        }
      } else if (cmd === "battle") {
        const encounterId = kv.id ?? kv.encounter ?? rest.split(/\s+/)[0];
        if (!encounterId) {
          errors.push({ line: lineNum, message: "Sintaxis esperada: @battle <encounterId>" });
        } else {
          nodes.push({
            id: nextId("battle"),
            type: "battle",
            encounterId
          });
        }
      } else if (cmd === "scene") {
        const tokens = rest.split(/\s+/).filter(Boolean);
        const firstIsKv = tokens[0]?.includes("=");
        const sceneId = kv.id ?? kv.scene ?? (firstIsKv ? undefined : tokens[0]);
        if (!sceneId) {
          errors.push({
            line: lineNum,
            message: "Sintaxis esperada: @scene <sceneId> [fade=fade_black] [dialogue=<id>]"
          });
        } else {
          nodes.push({
            id: nextId("scene"),
            type: "scene",
            sceneId,
            fade: kv.fade as ScreenFadeMode | undefined,
            startDialogueId: kv.dialogue
          });
        }
      } else {
        errors.push({ line: lineNum, message: `Comando desconocido '@${cmd}'.` });
      }
      continue;
    }

    // Dialogue line: `Hana [happy] (wave): "Hola mundo" cam=closeup voice=voice_1`
    const sayMatch =
      /^([^:\[\(]+?)(?:\s*\[([a-zA-Z0-9_-]+)\])?(?:\s*\(([a-zA-Z0-9_:-]+)\))?\s*:\s*"([^"]*)"(?:\s+(.+))?$/.exec(
        trimmed
      );
    if (sayMatch) {
      const speakerName = sayMatch[1].trim();
      const expression = sayMatch[2] as ExpressionPresetName | undefined;
      const animation = sayMatch[3];
      const dialogueText = sayMatch[4];
      const attrKv = sayMatch[5] ? parseKeyValues(sayMatch[5]) : {};
      const voiceAssetId = attrKv.voice || undefined;
      let cameraPreset: CameraPresetName | undefined;
      if (attrKv.cam) {
        if (VALID_CAMERA_PRESETS.has(attrKv.cam as CameraPresetName)) {
          cameraPreset = attrKv.cam as CameraPresetName;
        } else {
          errors.push({
            line: lineNum,
            message: `Cámara inválida '${attrKv.cam}'. Usa closeup, medium, wide, over_shoulder o custom.`
          });
        }
      }
      nodes.push({
        id: nextId("say"),
        type: "say",
        speakerId: speakerName.toLowerCase().replace(/\s+/g, "_"),
        speakerName,
        expression,
        animation,
        ...(voiceAssetId ? { voiceAssetId } : {}),
        ...(cameraPreset ? { cameraPreset } : {}),
        text: dialogueText
      });
      continue;
    }

    errors.push({
      line: lineNum,
      message: `No se pudo interpretar la línea: "${trimmed}"`
    });
  }

  return {
    graph: {
      id: graphId,
      name: graphName,
      nodes
    },
    errors
  };
}

/**
 * Serializes a DialogueGraph back to clean VRMStory DSL text.
 */
export function serializeStoryDSL(graph: DialogueGraph): string {
  const out: string[] = [`# ${graph.name}`];
  const referencedTargets = new Set<string>();
  for (const node of graph.nodes) {
    if (node.type === "jump") referencedTargets.add(node.targetNodeId);
    if (node.type === "branch") {
      referencedTargets.add(node.trueNodeId);
      if (node.falseNodeId) referencedTargets.add(node.falseNodeId);
    }
    if (node.type === "choice") {
      for (const c of node.choices) {
        if (c.targetNodeId) referencedTargets.add(c.targetNodeId);
      }
    }
  }

  for (const node of graph.nodes) {
    const isCustomLabel =
      referencedTargets.has(node.id) ||
      !/^(say|cam|fx|anim|cine|mode|jump|choice|var|if|quest|audio|scene|item|prop|battle)_\d+$/.test(
        node.id
      );
    if (isCustomLabel) {
      out.push("");
      out.push(`label ${node.id}:`);
    }

    switch (node.type) {
      case "say": {
        const expr = node.expression ? ` [${node.expression}]` : "";
        const anim = node.animation ? ` (${node.animation})` : "";
        const escaped = node.text.replace(/"/g, "'");
        const camPart = node.cameraPreset ? ` cam=${node.cameraPreset}` : "";
        const voicePart = node.voiceAssetId ? ` voice=${node.voiceAssetId}` : "";
        out.push(`${node.speakerName}${expr}${anim}: "${escaped}"${camPart}${voicePart}`);
        break;
      }
      case "camera": {
        const targetPart = node.shot.targetCharacterId ? ` target=${node.shot.targetCharacterId}` : "";
        const easingPart = node.easing && node.easing !== "easeInOut" ? ` easing=${node.easing}` : "";
        out.push(`@camera preset=${node.shot.preset}${targetPart} duration=${node.durationSec}${easingPart}`);
        break;
      }
      case "anim": {
        const expr = node.expression ? ` expression=${node.expression}` : "";
        out.push(`@anim ${node.characterId} clip=${node.animation}${expr}`);
        break;
      }
      case "effect": {
        if (node.lightPreset && !node.sceneParticles && !node.screenFade && !node.cameraShake) {
          out.push(`@light preset=${node.lightPreset}`);
        } else if (node.sceneParticles && !node.lightPreset && !node.screenFade && !node.cameraShake) {
          out.push(`@particles preset=${node.sceneParticles}`);
        } else {
          const parts: string[] = [];
          if (node.lightPreset) parts.push(`light=${node.lightPreset}`);
          if (node.sceneParticles) parts.push(`particles=${node.sceneParticles}`);
          if (node.screenFade) parts.push(`fade=${node.screenFade}`);
          if (node.cameraShake) parts.push(`shake=${node.cameraShake}`);
          out.push(`@effect ${parts.join(" ")}`);
        }
        break;
      }
      case "play_cinematic":
        out.push(`@cinematic ${node.cinematicId}`);
        break;
      case "switch_mode": {
        const charPart = node.characterId ? ` character=${node.characterId}` : "";
        out.push(`@mode ${node.mode}${charPart}`);
        break;
      }
      case "jump":
        out.push(`@jump ${node.targetNodeId}`);
        break;
      case "set_var": {
        if (node.op === "add") {
          out.push(`@add ${node.variable} ${String(node.value)}`);
        } else {
          const valStr = typeof node.value === "string" ? `"${node.value}"` : String(node.value);
          out.push(`@set ${node.variable} = ${valStr}`);
        }
        break;
      }
      case "branch": {
        const valStr =
          typeof node.condition.value === "string"
            ? `"${node.condition.value}"`
            : String(node.condition.value);
        const elsePart = node.falseNodeId ? ` else ${node.falseNodeId}` : "";
        out.push(
          `@if ${node.condition.variable} ${node.condition.op} ${valStr} goto ${node.trueNodeId}${elsePart}`
        );
        break;
      }
      case "quest": {
        if (node.action === "complete_objective") {
          out.push(`@quest objective ${node.questId} ${node.objectiveId ?? ""}`);
        } else {
          out.push(`@quest ${node.action} ${node.questId}`);
        }
        break;
      }
      case "item": {
        const cmd = node.action === "give" ? "@give_item" : "@remove_item";
        const qty = node.quantity ?? 1;
        out.push(qty !== 1 ? `${cmd} ${node.itemId} ${qty}` : `${cmd} ${node.itemId}`);
        break;
      }
      case "audio": {
        if (node.bgm) out.push(`@bgm ${node.bgm}`);
        if (node.sfx) out.push(`@sfx ${node.sfx}`);
        break;
      }
      case "prop_state":
        out.push(`@prop ${node.propId} ${node.state}`);
        break;
      case "battle":
        out.push(`@battle ${node.encounterId}`);
        break;
      case "scene": {
        const fadePart = node.fade ? ` fade=${node.fade}` : "";
        const dlgPart = node.startDialogueId ? ` dialogue=${node.startDialogueId}` : "";
        out.push(`@scene ${node.sceneId}${fadePart}${dlgPart}`);
        break;
      }
      case "choice":
        out.push("choice:");
        for (const c of node.choices) {
          const action = c.targetCinematicId
            ? `cinematic ${c.targetCinematicId}`
            : c.switchMode
              ? `mode ${c.switchMode}`
              : `goto ${c.targetNodeId ?? ""}`;
          out.push(`  - "${c.label}" -> ${action}`);
        }
        break;
    }
  }

  return out.join("\n").trim() + "\n";
}
