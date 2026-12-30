import React, { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, Code2, FileJson, GitBranch, LayoutList, Play, Trash2 } from "lucide-react";
import {
  parseStoryDSL,
  serializeStoryDSL,
  validateProject,
  type BgmPresetId,
  type DialogueNode,
  type ExpressionPresetName,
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
    case "audio":
      return "sky";
    case "scene":
      return "emerald";
    case "jump":
      return "rose";
    default:
      return "sky";
  }
}

export const DialogueHybridPanel: React.FC = () => {
  const { project, updateDialogueGraph, loadProject, setStatusMessage } = useProjectStore();
  const { playFromDialogueNode } = useEngine();
  const [mode, setMode] = useState<"visual" | "graph" | "dsl" | "json">("visual");
  const [selectedGraphNodeId, setSelectedGraphNodeId] = useState<string | null>(null);
  const activeScene = project.scenes.find((s) => s.id === project.activeSceneId) ?? project.scenes[0];
  const graph =
    project.dialogues.find((d) => d.id === activeScene?.activeDialogueId) ?? project.dialogues[0];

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
      } else if (node.type === "audio") {
        title = "Audio";
        subtitle = node.bgm ? `BGM: ${node.bgm}` : node.sfx ? `SFX: ${node.sfx}` : "Audio";
      } else if (node.type === "scene") {
        title = "Escena";
        subtitle = `→ ${node.sceneId}`;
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
    kind: "say" | "choice" | "camera" | "effect" | "set_var" | "quest" | "item" | "audio" | "scene"
  ) => {
    const id = `${kind}_${Date.now().toString(36)}`;
    const defaultChar = activeScene?.characters[0];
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
        choices: [
          { id: `${id}_a`, label: "Opción A", targetNodeId: graph.nodes[0]?.id },
          { id: `${id}_b`, label: "Explorar 3ª persona", switchMode: "third_person" }
        ]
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
            </StudioCard>
          )}
        </div>
      )}

      {/* VISUAL BLOCK EDITOR */}
      {mode === "visual" && (
        <>
          <div className="grid grid-cols-3 gap-1.5">
            <button className="studio-btn-primary" onClick={() => addNode("say")}>
              + Diálogo
            </button>
            <button className="studio-btn" onClick={() => addNode("choice")}>
              + Decisión
            </button>
            <button className="studio-btn" onClick={() => addNode("camera")}>
              + Cámara
            </button>
            <button className="studio-btn" onClick={() => addNode("effect")}>
              + Luz / FX
            </button>
            <button className="studio-btn" onClick={() => addNode("set_var")}>
              + Variable
            </button>
            <button className="studio-btn" onClick={() => addNode("quest")}>
              + Misión
            </button>
            <button className="studio-btn" onClick={() => addNode("item")}>
              + Ítem
            </button>
            <button className="studio-btn" onClick={() => addNode("audio")}>
              + Audio
            </button>
            <button className="studio-btn" onClick={() => addNode("scene")}>
              + Escena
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
                    <div className="grid grid-cols-3 gap-1">
                      <input
                        className="studio-input"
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
                      <select
                        className="studio-input"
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
                        className="studio-input"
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
                    <textarea
                      rows={2}
                      className="studio-input"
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
                    {node.choices.map((ch) => (
                      <div key={ch.id} className="flex items-center gap-1.5 rounded bg-slate-950/70 p-1.5">
                        <input
                          className="studio-input flex-1"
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
                        <span className="text-[10px] text-sky-400">
                          → {ch.targetCinematicId ?? ch.switchMode ?? ch.targetNodeId ?? "siguiente"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {node.type === "camera" && (
                  <div className="text-slate-300">
                    Plano: <strong className="text-sky-300">{node.shot.preset}</strong> ({node.durationSec}s)
                  </div>
                )}
                {node.type === "effect" && (
                  <div className="text-slate-300">
                    Luz: <strong className="text-amber-300">{node.lightPreset ?? "—"}</strong> · Partículas:{" "}
                    <strong className="text-purple-300">{node.sceneParticles ?? "—"}</strong>
                  </div>
                )}
                {node.type === "jump" && (
                  <div className="text-slate-300">
                    Saltar a etiqueta: <strong className="text-emerald-300">{node.targetNodeId}</strong>
                  </div>
                )}
                {node.type === "set_var" && (
                  <div className="text-slate-300">
                    Variable: <strong className="font-mono text-sky-300">{node.variable}</strong>{" "}
                    <span>{node.op === "add" ? "+=" : node.op === "toggle" ? "toggle" : "="}</span>{" "}
                    <strong className="font-mono text-emerald-300">{String(node.value)}</strong>
                  </div>
                )}
                {node.type === "branch" && (
                  <div className="text-slate-300">
                    Si <strong className="font-mono text-sky-300">{node.condition.variable}</strong>{" "}
                    {node.condition.op} {String(node.condition.value)} →{" "}
                    <strong className="text-emerald-300">{node.trueNodeId}</strong>
                    {node.falseNodeId && (
                      <>
                        {" "}
                        / sino <strong className="text-amber-300">{node.falseNodeId}</strong>
                      </>
                    )}
                  </div>
                )}
                {node.type === "quest" && (
                  <div className="text-slate-300">
                    Misión ({node.action}):{" "}
                    <strong className="font-mono text-amber-300">{node.questId}</strong>
                    {node.objectiveId && (
                      <span className="font-mono text-emerald-300"> · {node.objectiveId}</span>
                    )}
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
              </div>
            ))}
          </div>
        </>
      )}

      {/* DSL SCRIPT EDITOR */}
      {mode === "dsl" && (
        <div className="flex flex-1 flex-col gap-2">
          <div className="text-[10px] text-slate-400">
            Sintaxis: <code>Hana [happy] (wave): &quot;Texto&quot;</code>, <code>@camera preset=closeup</code>,{" "}
            <code>@light preset=neon_night</code>, <code>@bgm anime_chill</code>, <code>@sfx chime</code>,{" "}
            <code>@scene scene_2 fade=fade_black</code>, <code>@set var = true</code>,{" "}
            <code>@if var == true goto id</code>, <code>@quest objective id obj</code>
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
