import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Code2,
  Copy,
  FileJson,
  GitBranch,
  LayoutList,
  Play,
  Plus,
  Star,
  Trash2
} from "lucide-react";
import {
  parseStoryDSL,
  serializeStoryDSL,
  validateProject,
  type BgmPresetId,
  type CameraPresetName,
  type ConditionOp,
  type DialogueNode,
  type ExpressionPresetName,
  type GameVariableValue,
  type LightingPresetId,
  type PropStateMode,
  type SceneParticlePreset,
  type ScreenFadeMode,
  type SfxPresetId,
  type VRMStageProject
} from "@vrmstage/project-schema";
import { PROCEDURAL_ANIM_LIST } from "@vrmstage/engine-core";
import { useProjectStore } from "../store/useProjectStore";
import { useEngine } from "../context/EngineContext";
import { StudioCard, StudioSegmentedControl } from "./ui/StudioPrimitives";
import {
  VisualNodeGraph,
  type GraphNodeAccent,
  type VisualGraphEdge,
  type VisualGraphNode
} from "./VisualNodeGraph";

function parseScalar(raw: string): GameVariableValue {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (/^-?\d+(\.\d+)?$/.test(raw.trim())) return Number(raw.trim());
  return raw;
}

function getDialogueNodeAccent(type: DialogueNode["type"]): GraphNodeAccent {
  switch (type) {
    case "say":
      return "sky";
    case "choice":
      return "indigo";
    case "camera":
      return "purple";
    case "effect":
      return "amber";
    case "set_var":
      return "emerald";
    case "branch":
      return "fuchsia";
    case "quest":
      return "amber";
    case "item":
      return "amber";
    case "prop_state":
      return "emerald";
    case "audio":
      return "sky";
    case "scene":
      return "emerald";
    case "battle":
      return "rose";
    case "jump":
      return "rose";
    default:
      return "sky";
  }
}

export const DialogueHybridPanel: React.FC = () => {
  const {
    project,
    selectedDialogueId,
    setSelectedDialogueId,
    addDialogueGraph,
    duplicateDialogueGraph,
    renameDialogueGraph,
    removeDialogueGraph,
    setSceneActiveDialogue,
    updateDialogueGraph,
    loadProject,
    setStatusMessage
  } = useProjectStore();
  const { playFromDialogueNode } = useEngine();
  const [mode, setMode] = useState<"visual" | "graph" | "dsl" | "json">("visual");
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);
  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const graph =
    project.dialogues.find((d) => d.id === selectedDialogueId) ??
    project.dialogues.find((d) => d.id === activeScene?.activeDialogueId) ??
    project.dialogues[0];
  const sceneProps = activeScene?.props ?? [];
  const audioAssets = project.assets.filter((a) => a.kind === "audio");
  const isInitialForScene = Boolean(graph && activeScene?.activeDialogueId === graph.id);

  const [dslText, setDslText] = useState(() => (graph ? serializeStoryDSL(graph) : ""));
  const [dslErrors, setDslErrors] = useState<{ line: number; message: string }[]>([]);
  const [jsonText, setJsonText] = useState(() => JSON.stringify(project, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    if (mode === "dsl" && graph) {
      setDslText(serializeStoryDSL(graph));
      setDslErrors([]);
    } else if (mode === "json") {
      setJsonText(JSON.stringify(project, null, 2));
      setJsonError(null);
    }
  }, [mode, graph, project]);

  const visualGraphData = useMemo<{ nodes: VisualGraphNode[]; edges: VisualGraphEdge[] }>(() => {
    if (!graph) return { nodes: [], edges: [] };
    const nodes: VisualGraphNode[] = graph.nodes.map((node) => {
      let title = node.id;
      let subtitle: string = node.type;
      if (node.type === "say") {
        title = node.speakerName;
        subtitle = node.text;
      } else if (node.type === "choice") {
        title = "Decisión";
        subtitle = `${node.choices.length} opciones`;
      } else if (node.type === "camera") {
        title = "Cámara";
        subtitle = node.shot.preset;
      } else if (node.type === "effect") {
        title = "Luz / FX";
        subtitle = node.lightPreset ?? node.sceneParticles ?? "Efecto";
      } else if (node.type === "set_var") {
        title = `Var ${node.variable}`;
        subtitle = `${node.op} ${String(node.value)}`;
      } else if (node.type === "branch") {
        title = `Si ${node.condition.variable}`;
        subtitle = `${node.condition.op} ${String(node.condition.value)}`;
      } else if (node.type === "quest") {
        title = `Misión`;
        subtitle = `${node.action}: ${node.questId}`;
      } else if (node.type === "item") {
        title = node.action === "give" ? "Dar Ítem" : "Quitar Ítem";
        subtitle = `${node.itemId} ×${node.quantity ?? 1}`;
      } else if (node.type === "prop_state") {
        title = "Prop 3D";
        subtitle = `${node.propId} → ${node.state}`;
      } else if (node.type === "audio") {
        title = "Audio";
        subtitle = node.bgm ? `BGM: ${node.bgm}` : node.sfx ? `SFX: ${node.sfx}` : "Audio";
      } else if (node.type === "scene") {
        title = "Escena";
        subtitle = `→ ${node.sceneId}`;
      } else if (node.type === "battle") {
        title = "Combate";
        subtitle = `→ ${node.encounterId}`;
      } else if (node.type === "jump") {
        title = "Salto";
        subtitle = `→ ${node.targetNodeId}`;
      }
      return {
        id: node.id,
        title,
        subtitle,
        badge: node.type,
        accent: getDialogueNodeAccent(node.type)
      };
    });

    const nodeIds = new Set(graph.nodes.map((n) => n.id));
    const edges: VisualGraphEdge[] = [];
    graph.nodes.forEach((node, idx) => {
      const next = graph.nodes[idx + 1];
      if (node.type === "choice") {
        node.choices.forEach((ch, cIdx) => {
          if (ch.targetNodeId && nodeIds.has(ch.targetNodeId)) {
            edges.push({
              id: `${node.id}_c_${cIdx}`,
              from: node.id,
              to: ch.targetNodeId,
              label: ch.label.slice(0, 12),
              highlight: true
            });
          } else if (next && !ch.targetCinematicId && !ch.switchMode) {
            edges.push({
              id: `${node.id}_cnext_${cIdx}`,
              from: node.id,
              to: next.id,
              label: ch.label.slice(0, 10),
              dashed: true
            });
          }
        });
      } else if (node.type === "branch") {
        if (nodeIds.has(node.trueNodeId)) {
          edges.push({
            id: `${node.id}_true`,
            from: node.id,
            to: node.trueNodeId,
            label: "Sí",
            highlight: true
          });
        }
        if (node.falseNodeId && nodeIds.has(node.falseNodeId)) {
          edges.push({
            id: `${node.id}_false`,
            from: node.id,
            to: node.falseNodeId,
            label: "No",
            dashed: true
          });
        }
      } else if (node.type === "jump") {
        if (nodeIds.has(node.targetNodeId)) {
          edges.push({
            id: `${node.id}_jmp`,
            from: node.id,
            to: node.targetNodeId,
            label: "Salto"
          });
        }
      } else if (next) {
        edges.push({
          id: `${node.id}_seq`,
          from: node.id,
          to: next.id
        });
      }
    });

    return { nodes, edges };
  }, [graph]);

  if (!graph) return null;

  const selectedGraphNode = selectedGraphNodeId
    ? graph.nodes.find((n) => n.id === selectedGraphNodeId)
    : undefined;

  const updateNodes = (nodes: DialogueNode[]) => {
    updateDialogueGraph({ ...graph, nodes });
  };

  const addNode = (
    kind:
      | "say"
      | "choice"
      | "branch"
      | "camera"
      | "effect"
      | "set_var"
      | "quest"
      | "item"
      | "prop_state"
      | "audio"
      | "scene"
      | "battle"
      | "jump"
  ) => {
    const id = `${kind}_${Date.now().toString(36)}`;
    const defaultChar = activeScene?.characters[0];
    const firstNodeId = graph.nodes[0]?.id ?? id;
    let node: DialogueNode;
    if (kind === "say") {
      node = {
        id,
        type: "say",
        speakerId: defaultChar?.id ?? "hana",
        speakerName: defaultChar?.name ?? "Hana",
        expression: "happy",
        animation: "talk",
        text: "Nueva línea de diálogo..."
      };
    } else if (kind === "choice") {
      node = {
        id,
        type: "choice",
        prompt: "Elige una opción:",
        choices: [
          { id: `${id}_a`, label: "Opción A", targetNodeId: firstNodeId },
          { id: `${id}_b`, label: "Explorar 3ª persona", switchMode: "third_person" }
        ]
      };
    } else if (kind === "branch") {
      node = {
        id,
        type: "branch",
        condition: {
          variable: Object.keys(project.variables ?? {})[0] ?? "afinidad",
          op: ">=",
          value: 1
        },
        trueNodeId: firstNodeId
      };
    } else if (kind === "camera") {
      node = {
        id,
        type: "camera",
        shot: { preset: "closeup", targetCharacterId: defaultChar?.id ?? "hana" },
        durationSec: 0.9,
        easing: "easeInOut"
      };
    } else if (kind === "set_var") {
      node = {
        id,
        type: "set_var",
        variable: Object.keys(project.variables ?? {})[0] ?? "afinidad",
        op: "add",
        value: 1
      };
    } else if (kind === "quest") {
      const q = project.quests?.[0];
      node = {
        id,
        type: "quest",
        action: q?.objectives?.[0] ? "complete_objective" : "start",
        questId: q?.id ?? "quest_explore",
        objectiveId: q?.objectives?.[0]?.id
      };
    } else if (kind === "item") {
      node = {
        id,
        type: "item",
        action: "give",
        itemId: project.items?.[0]?.id ?? "pocion_vida",
        quantity: 1
      };
    } else if (kind === "prop_state") {
      node = {
        id,
        type: "prop_state",
        propId: sceneProps[0]?.id ?? "",
        state: "open"
      };
    } else if (kind === "audio") {
      node = {
        id,
        type: "audio",
        sfx: "chime"
      };
    } else if (kind === "scene") {
      const target =
        project.scenes.find((s) => s.id !== project.activeSceneId) ?? project.scenes[0];
      node = {
        id,
        type: "scene",
        sceneId: target?.id ?? "scene_1",
        fade: "fade_black"
      };
    } else if (kind === "battle") {
      node = {
        id,
        type: "battle",
        encounterId: project.battles?.[0]?.id ?? "battle_guardian"
      };
    } else if (kind === "jump") {
      node = {
        id,
        type: "jump",
        targetNodeId: firstNodeId
      };
    } else {
      node = {
        id,
        type: "effect",
        lightPreset: "anime_sunset",
        sceneParticles: "sakura"
      };
    }
    updateNodes([...graph.nodes, node]);
  };

  const moveNode = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= graph.nodes.length) return;
    const next = [...graph.nodes];
    const [item] = next.splice(idx, 1);
    next.splice(nextIdx, 0, item);
    updateNodes(next);
  };

  const applyDsl = () => {
    const res = parseStoryDSL(dslText, graph.id, graph.name);
    setDslErrors(res.errors);
    if (res.errors.length === 0) {
      updateDialogueGraph(res.graph);
      setStatusMessage("Script DSL aplicado y sincronizado con los bloques visuales.");
    }
  };

  const applyJson = () => {
    try {
      const parsed = JSON.parse(jsonText) as VRMStageProject;
      const issues = validateProject(parsed).filter((i) => i.severity === "error");
      if (issues.length > 0) {
        setJsonError(issues.map((i) => `${i.path}: ${i.message}`).join(" | "));
        return;
      }
      setJsonError(null);
      loadProject(parsed);
      setStatusMessage("Proyecto JSON actualizado correctamente.");
    } catch (err) {
      setJsonError(`JSON inválido: ${String(err)}`);
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3">
      {/* Multi-Dialogue Graph Manager */}
      <StudioCard className="space-y-2 p-2.5 text-[11px]">
        <div className="flex items-center gap-1.5">
          <select
            aria-label="Seleccionar guion de diálogo"
            className="studio-input min-w-0 flex-1 text-[11px] font-medium"
            value={graph.id}
            onChange={(e) => {
              setSelectedDialogueId(e.target.value);
              setSelectedGraphNodeId(null);
            }}
          >
            {project.dialogues.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({d.nodes.length})
              </option>
            ))}
          </select>
          <button
            type="button"
            title="Nuevo guion"
            onClick={() => {
              addDialogueGraph();
              setSelectedGraphNodeId(null);
            }}
            className="studio-btn shrink-0 px-2 py-1 text-[10px]"
          >
            <Plus className="h-3 w-3 text-sky-400" /> Nuevo
          </button>
          <button
            type="button"
            title="Duplicar guion"
            onClick={() => {
              duplicateDialogueGraph(graph.id);
              setSelectedGraphNodeId(null);
            }}
            className="studio-btn shrink-0 px-1.5 py-1 text-[10px]"
          >
            <Copy className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="Eliminar guion"
            disabled={project.dialogues.length <= 1}
            onClick={() => {
              removeDialogueGraph(graph.id);
              setSelectedGraphNodeId(null);
            }}
            className="studio-btn shrink-0 px-1.5 py-1 text-[10px] disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3 text-rose-400" />
          </button>
          <button
            type="button"
            title="Probar este guion"
            onClick={() => playFromDialogueNode(graph.id, graph.nodes[0]?.id ?? "")}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded bg-emerald-500/20 px-2 py-1 text-[10px] font-medium text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/35"
          >
            <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
            Probar
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <input
            aria-label="Nombre del guion"
            className="studio-input min-w-0 flex-1 py-1 text-[10.5px]"
            value={graph.name}
            onChange={(e) => renameDialogueGraph(graph.id, e.target.value)}
            placeholder="Nombre del guion"
          />
          {isInitialForScene ? (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/15 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-200">
              <Star className="h-2.5 w-2.5 fill-current" /> Inicial de escena
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setSceneActiveDialogue(graph.id)}
              className="studio-btn shrink-0 px-2 py-1 text-[9.5px] text-amber-200"
            >
              Usar como inicial
            </button>
          )}
        </div>
      </StudioCard>

      {/* Hybrid Mode Switcher */}
      <StudioSegmentedControl
        size="sm"
        value={mode}
        onChange={setMode}
        options={[
          { id: "visual", label: "Visual", icon: <LayoutList className="h-3 w-3" /> },
          { id: "graph", label: "Grafo", icon: <GitBranch className="h-3 w-3" /> },
          { id: "dsl", label: "DSL", icon: <Code2 className="h-3 w-3" /> },
          { id: "json", label: "JSON", icon: <FileJson className="h-3 w-3" /> }
        ]}
      />

      {/* INTERACTIVE VISUAL NODE GRAPH */}
      {mode === "graph" && (
        <div className="flex min-h-0 flex-1 flex-col gap-2.5">
          <div className="flex items-center justify-between text-[10.5px] text-slate-400">
            <span>Arrastra para mover · Clic en nodo para inspeccionar</span>
            <span className="font-mono text-sky-300">
              {visualGraphData.nodes.length} nodos · {visualGraphData.edges.length} enlaces
            </span>
          </div>

          <VisualNodeGraph
            nodes={visualGraphData.nodes}
            edges={visualGraphData.edges}
            selectedNodeId={selectedGraphNodeId}
            onSelectNode={setSelectedGraphNodeId}
            heightClass="flex-1 min-h-[260px]"
            emptyMessage="Añade nodos de diálogo o decisión en modo Visual para ver el flujo."
          />

          {selectedGraphNode && (
            <StudioCard className="p-2.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] font-semibold uppercase text-sky-300">
                  {selectedGraphNode.type} · {selectedGraphNode.id}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Probar diálogo desde este nodo"
                    onClick={() => graph && playFromDialogueNode(graph.id, selectedGraphNode.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-1 text-[10px] font-medium text-emerald-200 ring-1 ring-emerald-400/40 hover:bg-emerald-500/35"
                  >
                    <Play className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
                    <span>Probar</span>
                  </button>
                  <button
                    type="button"
                    className="studio-btn py-1 text-[10px]"
                    onClick={() => setMode("visual")}
                  >
                    Editar en Visual
                  </button>
                </div>
              </div>
              {selectedGraphNode.type === "say" && (
                <div className="text-slate-200">
                  <strong>{selectedGraphNode.speakerName}:</strong> {selectedGraphNode.text}
                </div>
              )}
              {selectedGraphNode.type === "choice" && (
                <div className="space-y-1 text-[10.5px] text-slate-300">
                  {selectedGraphNode.choices.map((ch) => (
                    <div key={ch.id}>
                      • {ch.label}{" "}
                      <span className="text-sky-400">
                        → {ch.targetNodeId ?? ch.targetCinematicId ?? ch.switchMode ?? "siguiente"}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {selectedGraphNode.type === "branch" && (
                <div className="text-slate-300">
                  Si {selectedGraphNode.condition.variable} {selectedGraphNode.condition.op}{" "}
                  {String(selectedGraphNode.condition.value)} →{" "}
                  <strong className="text-emerald-300">{selectedGraphNode.trueNodeId}</strong>
                </div>
              )}
              {selectedGraphNode.type === "quest" && (
                <div className="text-slate-300">
                  Misión: <strong>{selectedGraphNode.questId}</strong> ({selectedGraphNode.action})
                </div>
              )}
              {selectedGraphNode.type === "item" && (
                <div className="text-slate-300">
                  Ítem: <strong>{selectedGraphNode.itemId}</strong> ({selectedGraphNode.action === "give" ? "+" : "-"}
                  {selectedGraphNode.quantity ?? 1})
                </div>
              )}
              {selectedGraphNode.type === "prop_state" && (
                <div className="text-slate-300">
                  Prop 3D: <strong>{selectedGraphNode.propId}</strong> →{" "}
                  <strong className="text-emerald-300">{selectedGraphNode.state}</strong>
                </div>
              )}
              {selectedGraphNode.type === "set_var" && (
                <div className="text-slate-300">
                  {selectedGraphNode.variable} {selectedGraphNode.op} {String(selectedGraphNode.value)}
                </div>
              )}
              {selectedGraphNode.type === "camera" && (
                <div className="text-slate-300">
                  Plano: {selectedGraphNode.shot.preset} ({selectedGraphNode.durationSec}s)
                </div>
              )}
              {selectedGraphNode.type === "effect" && (
                <div className="text-slate-300">
                  Luz: {selectedGraphNode.lightPreset ?? "—"} · Partículas:{" "}
                  {selectedGraphNode.sceneParticles ?? "—"}
                </div>
              )}
              {selectedGraphNode.type === "audio" && (
                <div className="text-slate-300">
                  BGM: {selectedGraphNode.bgm ?? "—"} · SFX: {selectedGraphNode.sfx ?? "—"}
                  {selectedGraphNode.audioAssetId ? ` · Pista: ${selectedGraphNode.audioAssetId}` : ""}
                </div>
              )}
              {selectedGraphNode.type === "scene" && (
                <div className="text-slate-300">
                  Escena destino: <strong className="text-emerald-300">{selectedGraphNode.sceneId}</strong>
                  {selectedGraphNode.fade ? ` · ${selectedGraphNode.fade}` : ""}
                </div>
              )}
              {selectedGraphNode.type === "battle" && (
                <div className="text-slate-300">
                  Encuentro RPG: <strong className="text-rose-300">{selectedGraphNode.encounterId}</strong>
                </div>
              )}
            </StudioCard>
          )}
        </div>
      )}

      {/* VISUAL BLOCK EDITOR */}
      {mode === "visual" && (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            <button className="studio-btn-primary text-[10px]" onClick={() => addNode("say")}>
              + Diálogo
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("choice")}>
              + Decisión
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("branch")}>
              + Rama Si
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("camera")}>
              + Cámara
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("effect")}>
              + Luz / FX
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("set_var")}>
              + Variable
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("quest")}>
              + Misión
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("item")}>
              + Ítem
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("prop_state")}>
              + Prop 3D
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("audio")}>
              + Audio
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("scene")}>
              + Escena
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("battle")}>
              + Combate
            </button>
            <button className="studio-btn text-[10px]" onClick={() => addNode("jump")}>
              + Salto
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto pr-0.5">
            {graph.nodes.map((node, idx) => (
              <div
                key={node.id}
                className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-[11px]"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-indigo-300">
                    {node.type} · {node.id}
                  </span>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      title="Probar diálogo desde este nodo"
                      onClick={() => playFromDialogueNode(graph.id, node.id)}
                      className="p-0.5 text-emerald-400 hover:text-emerald-200"
                    >
                      <Play className="h-3 w-3 fill-current" aria-hidden="true" />
                    </button>
                    <button className="p-0.5 text-slate-400 hover:text-white" onClick={() => moveNode(idx, -1)}>
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button className="p-0.5 text-slate-400 hover:text-white" onClick={() => moveNode(idx, 1)}>
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      className="p-0.5 text-slate-400 hover:text-rose-400"
                      onClick={() => updateNodes(graph.nodes.filter((n) => n.id !== node.id))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {node.type === "say" && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-2 gap-1">
                      <select
                        className="studio-input text-[10px]"
                        value={
                          activeScene?.characters.some((c) => c.id === node.speakerId)
                            ? node.speakerId
                            : ""
                        }
                        onChange={(e) => {
                          const cid = e.target.value;
                          const ch = activeScene?.characters.find((c) => c.id === cid);
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "say"
                                ? {
                                    ...n,
                                    speakerId: ch ? ch.id : undefined,
                                    speakerName: ch ? ch.name : n.speakerName
                                  }
                                : n
                            )
                          );
                        }}
                      >
                        <option value="">(Hablante libre)</option>
                        {(activeScene?.characters ?? []).map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                      <input
                        className="studio-input text-[10px]"
                        value={node.speakerName}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "say"
                                ? { ...n, speakerName: e.target.value }
                                : n
                            )
                          )
                        }
                        placeholder="Hablante"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <select
                        className="studio-input text-[10px]"
                        value={node.expression ?? "neutral"}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "say"
                                ? { ...n, expression: e.target.value as ExpressionPresetName }
                                : n
                            )
                          )
                        }
                      >
                        <option value="neutral">Neutral</option>
                        <option value="happy">Feliz</option>
                        <option value="surprised">Sorpresa</option>
                        <option value="relaxed">Relajado</option>
                        <option value="sad">Triste</option>
                        <option value="angry">Enojado</option>
                      </select>
                      <select
                        className="studio-input text-[10px]"
                        value={node.animation ?? "talk"}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "say"
                                ? { ...n, animation: e.target.value }
                                : n
                            )
                          )
                        }
                      >
                        {PROCEDURAL_ANIM_LIST.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.id}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      <label className="text-[9.5px] text-slate-400">
                        Auto-cámara
                        <select
                          className="studio-input mt-0.5 text-[10px]"
                          value={node.cameraPreset ?? ""}
                          onChange={(e) =>
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "say"
                                  ? {
                                      ...n,
                                      cameraPreset: (e.target.value || undefined) as
                                        | CameraPresetName
                                        | undefined
                                    }
                                  : n
                              )
                            )
                          }
                        >
                          <option value="">(sin cambio)</option>
                          <option value="closeup">closeup</option>
                          <option value="medium">medium</option>
                          <option value="wide">wide</option>
                          <option value="over_shoulder">over_shoulder</option>
                        </select>
                      </label>
                      <label className="text-[9.5px] text-slate-400">
                        Voz / Lip-Sync
                        <select
                          className="studio-input mt-0.5 text-[10px]"
                          value={node.voiceAssetId ?? ""}
                          onChange={(e) =>
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "say"
                                  ? { ...n, voiceAssetId: e.target.value || undefined }
                                  : n
                              )
                            )
                          }
                        >
                          <option value="">(blip automático)</option>
                          {audioAssets.map((a) => (
                            <option key={a.id} value={a.id}>
                              {a.name}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      className="studio-input text-[10.5px]"
                      placeholder="Texto... (soporta {variable} e {item:id})"
                      value={node.text}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "say"
                              ? { ...n, text: e.target.value }
                              : n
                          )
                        )
                      }
                    />
                  </div>
                )}

                {node.type === "choice" && (
                  <div className="space-y-1.5">
                    <input
                      className="studio-input text-[10px]"
                      placeholder="Pregunta / encabezado (opcional, usa {var})"
                      value={node.prompt ?? ""}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "choice"
                              ? { ...n, prompt: e.target.value || undefined }
                              : n
                          )
                        )
                      }
                    />
                    {node.choices.map((ch) => {
                      const destValue = ch.switchMode
                        ? `mode:${ch.switchMode}`
                        : ch.targetCinematicId
                          ? `cine:${ch.targetCinematicId}`
                          : ch.targetNodeId
                            ? `node:${ch.targetNodeId}`
                            : "";
                      return (
                        <div key={ch.id} className="space-y-1 rounded bg-slate-950/70 p-1.5">
                          <div className="flex items-center gap-1">
                            <input
                              className="studio-input min-w-0 flex-1 text-[10px]"
                              value={ch.label}
                              onChange={(e) =>
                                updateNodes(
                                  graph.nodes.map((n) =>
                                    n.id === node.id && n.type === "choice"
                                      ? {
                                          ...n,
                                          choices: n.choices.map((c) =>
                                            c.id === ch.id ? { ...c, label: e.target.value } : c
                                          )
                                        }
                                      : n
                                  )
                                )
                              }
                            />
                            <button
                              type="button"
                              title="Condición de opción"
                              onClick={() =>
                                updateNodes(
                                  graph.nodes.map((n) =>
                                    n.id === node.id && n.type === "choice"
                                      ? {
                                          ...n,
                                          choices: n.choices.map((c) =>
                                            c.id === ch.id
                                              ? {
                                                  ...c,
                                                  condition: c.condition
                                                    ? undefined
                                                    : {
                                                        variable:
                                                          Object.keys(project.variables ?? {})[0] ??
                                                          "afinidad",
                                                        op: ">=",
                                                        value: 1
                                                      }
                                                }
                                              : c
                                          )
                                        }
                                      : n
                                  )
                                )
                              }
                              className={`cursor-pointer rounded border px-1.5 py-0.5 text-[9px] ${
                                ch.condition
                                  ? "border-fuchsia-400/50 bg-fuchsia-500/20 text-fuchsia-200"
                                  : "border-slate-700 text-slate-400"
                              }`}
                            >
                              Si
                            </button>
                            <button
                              type="button"
                              title="Eliminar opción"
                              onClick={() =>
                                updateNodes(
                                  graph.nodes.map((n) =>
                                    n.id === node.id && n.type === "choice"
                                      ? { ...n, choices: n.choices.filter((c) => c.id !== ch.id) }
                                      : n
                                  )
                                )
                              }
                              className="cursor-pointer px-1 text-slate-500 hover:text-rose-400"
                            >
                              ×
                            </button>
                          </div>
                          <select
                            className="studio-input text-[9.5px]"
                            value={destValue}
                            onChange={(e) => {
                              const raw = e.target.value;
                              updateNodes(
                                graph.nodes.map((n) =>
                                  n.id === node.id && n.type === "choice"
                                    ? {
                                        ...n,
                                        choices: n.choices.map((c) => {
                                          if (c.id !== ch.id) return c;
                                          const base: typeof c = {
                                            ...c,
                                            targetNodeId: undefined,
                                            targetCinematicId: undefined,
                                            switchMode: undefined
                                          };
                                          if (raw.startsWith("mode:")) {
                                            base.switchMode = raw.slice(5) as
                                              | "vn_stage"
                                              | "third_person";
                                          } else if (raw.startsWith("cine:")) {
                                            base.targetCinematicId = raw.slice(5);
                                          } else if (raw.startsWith("node:")) {
                                            base.targetNodeId = raw.slice(5);
                                          }
                                          return base;
                                        })
                                      }
                                    : n
                                )
                              );
                            }}
                          >
                            <option value="">→ Siguiente nodo</option>
                            <optgroup label="Ir a nodo">
                              {graph.nodes.map((tgt) => (
                                <option key={tgt.id} value={`node:${tgt.id}`}>
                                  Nodo: {tgt.id} ({tgt.type})
                                </option>
                              ))}
                            </optgroup>
                            <optgroup label="Modo de control">
                              <option value="mode:third_person">Modo 3ª persona</option>
                              <option value="mode:vn_stage">Modo Novela Visual</option>
                            </optgroup>
                            {project.cinematics.length > 0 && (
                              <optgroup label="Cinemáticas">
                                {project.cinematics.map((c) => (
                                  <option key={c.id} value={`cine:${c.id}`}>
                                    Cinemática: {c.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                          </select>
                          {ch.condition && (
                            <div className="grid grid-cols-[1fr_46px_54px] gap-1">
                              <input
                                className="studio-input font-mono text-[9.5px]"
                                list={`dlg-vars-${node.id}`}
                                value={ch.condition.variable}
                                onChange={(e) =>
                                  updateNodes(
                                    graph.nodes.map((n) =>
                                      n.id === node.id && n.type === "choice"
                                        ? {
                                            ...n,
                                            choices: n.choices.map((c) =>
                                              c.id === ch.id && c.condition
                                                ? {
                                                    ...c,
                                                    condition: {
                                                      ...c.condition,
                                                      variable: e.target.value
                                                    }
                                                  }
                                                : c
                                            )
                                          }
                                        : n
                                    )
                                  )
                                }
                              />
                              <select
                                className="studio-input font-mono text-[9.5px]"
                                value={ch.condition.op}
                                onChange={(e) =>
                                  updateNodes(
                                    graph.nodes.map((n) =>
                                      n.id === node.id && n.type === "choice"
                                        ? {
                                            ...n,
                                            choices: n.choices.map((c) =>
                                              c.id === ch.id && c.condition
                                                ? {
                                                    ...c,
                                                    condition: {
                                                      ...c.condition,
                                                      op: e.target.value as ConditionOp
                                                    }
                                                  }
                                                : c
                                            )
                                          }
                                        : n
                                    )
                                  )
                                }
                              >
                                <option value=">=">&gt;=</option>
                                <option value="==">==</option>
                                <option value="!=">!=</option>
                                <option value=">">&gt;</option>
                                <option value="<=">&lt;=</option>
                                <option value="<">&lt;</option>
                              </select>
                              <input
                                className="studio-input font-mono text-[9.5px]"
                                value={String(ch.condition.value)}
                                onChange={(e) =>
                                  updateNodes(
                                    graph.nodes.map((n) =>
                                      n.id === node.id && n.type === "choice"
                                        ? {
                                            ...n,
                                            choices: n.choices.map((c) =>
                                              c.id === ch.id && c.condition
                                                ? {
                                                    ...c,
                                                    condition: {
                                                      ...c.condition,
                                                      value: parseScalar(e.target.value)
                                                    }
                                                  }
                                                : c
                                            )
                                          }
                                        : n
                                    )
                                  )
                                }
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                    <datalist id={`dlg-vars-${node.id}`}>
                      {Object.keys(project.variables ?? {}).map((v) => (
                        <option key={v} value={v} />
                      ))}
                      {(project.items ?? []).map((it) => (
                        <option key={`item:${it.id}`} value={`item:${it.id}`}>
                          {it.name}
                        </option>
                      ))}
                    </datalist>
                    <button
                      type="button"
                      onClick={() =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "choice"
                              ? {
                                  ...n,
                                  choices: [
                                    ...n.choices,
                                    {
                                      id: `${node.id}_opt_${Date.now().toString(36)}`,
                                      label: `Opción ${n.choices.length + 1}`,
                                      targetNodeId: graph.nodes[0]?.id
                                    }
                                  ]
                                }
                              : n
                          )
                        )
                      }
                      className="studio-btn w-full justify-center py-1 text-[10px]"
                    >
                      + Opción
                    </button>
                  </div>
                )}

                {node.type === "camera" && (
                  <div className="grid grid-cols-[1fr_1fr_64px] gap-1.5">
                    <select
                      className="studio-input text-[10px]"
                      value={node.shot.preset}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "camera"
                              ? {
                                  ...n,
                                  shot: {
                                    ...n.shot,
                                    preset: e.target.value as CameraPresetName
                                  }
                                }
                              : n
                          )
                        )
                      }
                    >
                      <option value="closeup">closeup</option>
                      <option value="medium">medium</option>
                      <option value="wide">wide</option>
                      <option value="over_shoulder">over_shoulder</option>
                      <option value="custom">custom</option>
                    </select>
                    <select
                      className="studio-input text-[10px]"
                      value={node.shot.targetCharacterId ?? ""}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "camera"
                              ? {
                                  ...n,
                                  shot: {
                                    ...n.shot,
                                    targetCharacterId: e.target.value || undefined
                                  }
                                }
                              : n
                          )
                        )
                      }
                    >
                      <option value="">(1º personaje)</option>
                      {(activeScene?.characters ?? []).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      step={0.1}
                      className="studio-input font-mono text-[10px]"
                      title="Duración (s)"
                      value={node.durationSec}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "camera"
                              ? { ...n, durationSec: Math.max(0, Number(e.target.value) || 0) }
                              : n
                          )
                        )
                      }
                    />
                  </div>
                )}

                {node.type === "effect" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      className="studio-input text-[10px]"
                      value={node.lightPreset ?? ""}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "effect"
                              ? {
                                  ...n,
                                  lightPreset: (e.target.value || undefined) as
                                    | LightingPresetId
                                    | undefined
                                }
                              : n
                          )
                        )
                      }
                    >
                      <option value="">(sin luz)</option>
                      <option value="sunny_day">Día soleado</option>
                      <option value="anime_sunset">Atardecer</option>
                      <option value="neon_night">Noche neón</option>
                      <option value="studio">Estudio</option>
                      <option value="dramatic">Dramático</option>
                    </select>
                    <select
                      className="studio-input text-[10px]"
                      value={node.sceneParticles ?? ""}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "effect"
                              ? {
                                  ...n,
                                  sceneParticles: (e.target.value || undefined) as
                                    | SceneParticlePreset
                                    | undefined
                                }
                              : n
                          )
                        )
                      }
                    >
                      <option value="">(sin partículas)</option>
                      <option value="none">Ninguna</option>
                      <option value="sakura">Sakura</option>
                      <option value="dust">Polvo</option>
                      <option value="rain">Lluvia</option>
                      <option value="snow">Nieve</option>
                    </select>
                    <select
                      className="studio-input text-[10px]"
                      value={node.screenFade ?? ""}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "effect"
                              ? {
                                  ...n,
                                  screenFade: (e.target.value || undefined) as
                                    | ScreenFadeMode
                                    | undefined
                                }
                              : n
                          )
                        )
                      }
                    >
                      <option value="">(sin fade)</option>
                      <option value="none">Limpiar</option>
                      <option value="fade_black">Fundido negro</option>
                      <option value="fade_white">Fundido blanco</option>
                      <option value="fade_in">Aparición</option>
                    </select>
                    <input
                      type="number"
                      min={0}
                      max={2}
                      step={0.1}
                      className="studio-input font-mono text-[10px]"
                      placeholder="Shake"
                      title="Sacudida de cámara"
                      value={node.cameraShake ?? 0}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "effect"
                              ? {
                                  ...n,
                                  cameraShake: Math.max(0, Number(e.target.value) || 0) || undefined
                                }
                              : n
                          )
                        )
                      }
                    />
                  </div>
                )}

                {node.type === "jump" && (
                  <select
                    className="studio-input text-[10px]"
                    value={node.targetNodeId}
                    onChange={(e) =>
                      updateNodes(
                        graph.nodes.map((n) =>
                          n.id === node.id && n.type === "jump"
                            ? { ...n, targetNodeId: e.target.value }
                            : n
                        )
                      )
                    }
                  >
                    {graph.nodes.map((tgt) => (
                      <option key={tgt.id} value={tgt.id}>
                        → {tgt.id} ({tgt.type})
                      </option>
                    ))}
                  </select>
                )}

                {node.type === "set_var" && (
                  <div className="grid grid-cols-[1fr_64px_68px] gap-1.5">
                    <input
                      className="studio-input font-mono text-[10px]"
                      list={`setvar-dl-${node.id}`}
                      value={node.variable}
                      placeholder="variable"
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "set_var"
                              ? { ...n, variable: e.target.value }
                              : n
                          )
                        )
                      }
                    />
                    <datalist id={`setvar-dl-${node.id}`}>
                      {Object.keys(project.variables ?? {}).map((v) => (
                        <option key={v} value={v} />
                      ))}
                    </datalist>
                    <select
                      className="studio-input font-mono text-[10px]"
                      value={node.op}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "set_var"
                              ? { ...n, op: e.target.value as "set" | "add" | "toggle" }
                              : n
                          )
                        )
                      }
                    >
                      <option value="set">=</option>
                      <option value="add">+=</option>
                      <option value="toggle">!</option>
                    </select>
                    <input
                      className="studio-input font-mono text-[10px]"
                      value={String(node.value)}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "set_var"
                              ? { ...n, value: parseScalar(e.target.value) }
                              : n
                          )
                        )
                      }
                    />
                  </div>
                )}

                {node.type === "branch" && (
                  <div className="space-y-1.5">
                    <div className="grid grid-cols-[1fr_52px_62px] gap-1">
                      <input
                        className="studio-input font-mono text-[10px]"
                        list={`branch-vars-${node.id}`}
                        value={node.condition.variable}
                        placeholder="var o item:id"
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "branch"
                                ? {
                                    ...n,
                                    condition: { ...n.condition, variable: e.target.value }
                                  }
                                : n
                            )
                          )
                        }
                      />
                      <select
                        className="studio-input font-mono text-[10px]"
                        value={node.condition.op}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "branch"
                                ? {
                                    ...n,
                                    condition: {
                                      ...n.condition,
                                      op: e.target.value as ConditionOp
                                    }
                                  }
                                : n
                            )
                          )
                        }
                      >
                        <option value=">=">&gt;=</option>
                        <option value="==">==</option>
                        <option value="!=">!=</option>
                        <option value=">">&gt;</option>
                        <option value="<=">&lt;=</option>
                        <option value="<">&lt;</option>
                      </select>
                      <input
                        className="studio-input font-mono text-[10px]"
                        value={String(node.condition.value)}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "branch"
                                ? {
                                    ...n,
                                    condition: {
                                      ...n.condition,
                                      value: parseScalar(e.target.value)
                                    }
                                  }
                                : n
                            )
                          )
                        }
                      />
                    </div>
                    <datalist id={`branch-vars-${node.id}`}>
                      {Object.keys(project.variables ?? {}).map((v) => (
                        <option key={v} value={v} />
                      ))}
                      {(project.items ?? []).map((it) => (
                        <option key={`item:${it.id}`} value={`item:${it.id}`}>
                          {it.name}
                        </option>
                      ))}
                    </datalist>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="text-[9.5px] text-emerald-300">
                        Si verdadero
                        <select
                          className="studio-input mt-0.5 text-[10px] text-slate-100"
                          value={node.trueNodeId}
                          onChange={(e) =>
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "branch"
                                  ? { ...n, trueNodeId: e.target.value }
                                  : n
                              )
                            )
                          }
                        >
                          {graph.nodes.map((tgt) => (
                            <option key={tgt.id} value={tgt.id}>
                              {tgt.id} ({tgt.type})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-[9.5px] text-amber-300">
                        Si falso
                        <select
                          className="studio-input mt-0.5 text-[10px] text-slate-100"
                          value={node.falseNodeId ?? ""}
                          onChange={(e) =>
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "branch"
                                  ? { ...n, falseNodeId: e.target.value || undefined }
                                  : n
                              )
                            )
                          }
                        >
                          <option value="">(continuar)</option>
                          {graph.nodes.map((tgt) => (
                            <option key={tgt.id} value={tgt.id}>
                              {tgt.id} ({tgt.type})
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  </div>
                )}

                {node.type === "quest" && (() => {
                  const selectedQuest = (project.quests ?? []).find((q) => q.id === node.questId);
                  return (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <select
                          className="studio-input text-[10px]"
                          value={node.action}
                          onChange={(e) =>
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "quest"
                                  ? {
                                      ...n,
                                      action: e.target.value as
                                        | "start"
                                        | "complete_objective"
                                        | "complete"
                                    }
                                  : n
                              )
                            )
                          }
                        >
                          <option value="start">Iniciar</option>
                          <option value="complete_objective">Completar obj.</option>
                          <option value="complete">Completar misión</option>
                        </select>
                        <select
                          className="studio-input text-[10px]"
                          value={node.questId}
                          onChange={(e) => {
                            const q = (project.quests ?? []).find((it) => it.id === e.target.value);
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "quest"
                                  ? {
                                      ...n,
                                      questId: e.target.value,
                                      objectiveId: q?.objectives[0]?.id
                                    }
                                  : n
                              )
                            );
                          }}
                        >
                          {(project.quests ?? []).length === 0 && (
                            <option value={node.questId}>{node.questId}</option>
                          )}
                          {(project.quests ?? []).map((q) => (
                            <option key={q.id} value={q.id}>
                              {q.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      {node.action === "complete_objective" && (
                        <select
                          className="studio-input text-[10px]"
                          value={node.objectiveId ?? ""}
                          onChange={(e) =>
                            updateNodes(
                              graph.nodes.map((n) =>
                                n.id === node.id && n.type === "quest"
                                  ? { ...n, objectiveId: e.target.value || undefined }
                                  : n
                              )
                            )
                          }
                        >
                          <option value="">(Elegir objetivo)</option>
                          {(selectedQuest?.objectives ?? []).map((obj) => (
                            <option key={obj.id} value={obj.id}>
                              {obj.label} ({obj.id})
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  );
                })()}

                {node.type === "prop_state" && (
                  <div className="grid grid-cols-[1fr_100px] gap-1.5">
                    <select
                      className="studio-input text-[10px]"
                      value={node.propId}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "prop_state"
                              ? { ...n, propId: e.target.value }
                              : n
                          )
                        )
                      }
                    >
                      <option value="">(Elegir prop 3D)</option>
                      {sceneProps.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.id})
                        </option>
                      ))}
                    </select>
                    <select
                      className="studio-input text-[10px]"
                      value={node.state}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "prop_state"
                              ? { ...n, state: e.target.value as PropStateMode }
                              : n
                          )
                        )
                      }
                    >
                      <option value="default">Normal</option>
                      <option value="open">Abierto</option>
                      <option value="activated">Activado</option>
                      <option value="hidden">Oculto</option>
                    </select>
                  </div>
                )}

                {node.type === "item" && (
                  <div className="grid grid-cols-[100px_1fr_56px] gap-1.5">
                    <select
                      className="studio-input text-[10px]"
                      value={node.action}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "item"
                              ? { ...n, action: e.target.value as "give" | "remove" }
                              : n
                          )
                        )
                      }
                    >
                      <option value="give">Dar ítem</option>
                      <option value="remove">Quitar ítem</option>
                    </select>
                    <div>
                      <input
                        className="studio-input font-mono text-[10px]"
                        list={`dlg-items-${node.id}`}
                        placeholder="item_id"
                        value={node.itemId}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "item"
                                ? { ...n, itemId: e.target.value }
                                : n
                            )
                          )
                        }
                      />
                      <datalist id={`dlg-items-${node.id}`}>
                        {(project.items ?? []).map((it) => (
                          <option key={it.id} value={it.id}>
                            {it.name}
                          </option>
                        ))}
                      </datalist>
                    </div>
                    <input
                      type="number"
                      min={1}
                      className="studio-input font-mono text-[10px]"
                      value={node.quantity ?? 1}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "item"
                              ? { ...n, quantity: Math.max(1, Number(e.target.value) || 1) }
                              : n
                          )
                        )
                      }
                    />
                  </div>
                )}
                {node.type === "audio" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="text-[10px] text-slate-400">
                      BGM
                      <select
                        className="studio-input mt-0.5"
                        value={node.bgm ?? ""}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "audio"
                                ? {
                                    ...n,
                                    bgm: (e.target.value || undefined) as BgmPresetId | undefined
                                  }
                                : n
                            )
                          )
                        }
                      >
                        <option value="">(sin cambio)</option>
                        <option value="none">Silencio (none)</option>
                        <option value="anime_chill">Anime Chill</option>
                        <option value="cyber_pulse">Cyber Pulse</option>
                        <option value="shrine_breeze">Shrine Breeze</option>
                        <option value="dramatic_tension">Dramatic Tension</option>
                      </select>
                    </label>
                    <label className="text-[10px] text-slate-400">
                      SFX
                      <select
                        className="studio-input mt-0.5"
                        value={node.sfx ?? ""}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "audio"
                                ? {
                                    ...n,
                                    sfx: (e.target.value || undefined) as SfxPresetId | undefined
                                  }
                                : n
                            )
                          )
                        }
                      >
                        <option value="">(ninguno)</option>
                        <option value="chime">chime</option>
                        <option value="confirm">confirm</option>
                        <option value="select">select</option>
                        <option value="quest_complete">quest_complete</option>
                        <option value="magic_sparkle">magic_sparkle</option>
                        <option value="whoosh">whoosh</option>
                        <option value="footstep">footstep</option>
                      </select>
                    </label>
                  </div>
                )}
                {node.type === "scene" && (
                  <div className="grid grid-cols-2 gap-1.5">
                    <label className="text-[10px] text-slate-400">
                      Escena destino
                      <select
                        className="studio-input mt-0.5"
                        value={node.sceneId}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "scene"
                                ? { ...n, sceneId: e.target.value }
                                : n
                            )
                          )
                        }
                      >
                        {project.scenes.map((sc) => (
                          <option key={sc.id} value={sc.id}>
                            {sc.name} ({sc.id})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Transición (Fade)
                      <select
                        className="studio-input mt-0.5"
                        value={node.fade ?? "fade_black"}
                        onChange={(e) =>
                          updateNodes(
                            graph.nodes.map((n) =>
                              n.id === node.id && n.type === "scene"
                                ? { ...n, fade: e.target.value as ScreenFadeMode }
                                : n
                            )
                          )
                        }
                      >
                        <option value="none">Corte directo</option>
                        <option value="fade_black">Fundido a negro</option>
                        <option value="fade_white">Fundido a blanco</option>
                      </select>
                    </label>
                  </div>
                )}
                {node.type === "battle" && (
                  <label className="block text-[10px] text-slate-400">
                    Encuentro RPG 3D
                    <select
                      className="studio-input mt-0.5"
                      value={node.encounterId}
                      onChange={(e) =>
                        updateNodes(
                          graph.nodes.map((n) =>
                            n.id === node.id && n.type === "battle"
                              ? { ...n, encounterId: e.target.value }
                              : n
                          )
                        )
                      }
                    >
                      <option value="">(Elegir encuentro)</option>
                      {(project.battles ?? []).map((enc) => (
                        <option key={enc.id} value={enc.id}>
                          {enc.name} ({enc.id})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            ))}
          </div>
        </>
      )}

      {/* DSL SCRIPT EDITOR */}
      {mode === "dsl" && (
        <div className="flex flex-1 flex-col gap-2">
          <div className="text-[10px] text-slate-400">
            Sintaxis: <code>Hana [happy] (wave): &quot;Tienes {"{oro}"} oro&quot; cam=closeup voice=id</code>,{" "}
            <code>@prop prop_portal activated</code>, <code>@battle battle_guardian</code>,{" "}
            <code>@camera preset=closeup</code>,{" "}
            <code>@light preset=neon_night</code>, <code>@bgm anime_chill</code>, <code>@sfx chime</code>,{" "}
            <code>@scene scene_2 fade=fade_black</code>, <code>@set var = true</code>,{" "}
            <code>@if item:llave_antigua &gt;= 1 goto id</code>, <code>@quest objective id obj</code>
          </div>
          <textarea
            className="studio-input flex-1 resize-none font-mono text-[11px] leading-relaxed"
            value={dslText}
            onChange={(e) => setDslText(e.target.value)}
          />
          {dslErrors.length > 0 && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2 text-[10px] text-rose-200">
              {dslErrors.map((e, i) => (
                <div key={i}>
                  Línea {e.line}: {e.message}
                </div>
              ))}
            </div>
          )}
          <button className="studio-btn-primary" onClick={applyDsl}>
            <Check className="h-3.5 w-3.5" /> Aplicar Script DSL
          </button>
        </div>
      )}

      {/* RAW JSON PROJECT EDITOR */}
      {mode === "json" && (
        <div className="flex flex-1 flex-col gap-2">
          <textarea
            className="studio-input flex-1 resize-none font-mono text-[10px] leading-relaxed"
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
          />
          {jsonError && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 p-2 text-[10px] text-rose-200">
              {jsonError}
            </div>
          )}
          <button className="studio-btn-primary" onClick={applyJson}>
            <Check className="h-3.5 w-3.5" /> Aplicar JSON del Proyecto
          </button>
        </div>
      )}
    </div>
  );
};
