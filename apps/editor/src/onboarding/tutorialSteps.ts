import type { ProjectGenre } from "@vrmstage/project-schema";
import type { StudioTab } from "../store/useProjectStore";
import type { StorageLike } from "../store/workspaceLayout";

export type TutorialAnchorId =
  | "menubar"
  | "hierarchy"
  | "toolbar"
  | "viewport"
  | "inspector"
  | "bottom-dock"
  | "play-controls";

export interface TutorialStep {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  tip: string;
  targetAnchor: TutorialAnchorId;
  shortcuts?: string[];
  highlightTab?: StudioTab;
}

export const TUTORIAL_STORAGE_KEY = "vrmstage.editor.tutorial.v1";

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: "welcome",
    title: "Bienvenido al Motor VRMStage",
    subtitle: "Espacio de trabajo estilo Game Engine",
    description:
      "La interfaz ahora se organiza en paneles acoplables como en un motor 3D profesional: barra de menús y herramientas arriba, Jerarquía a la izquierda, Viewport 3D en el centro, Inspector a la derecha y Consola/Recursos abajo.",
    tip: "Puedes redimensionar cada panel arrastrando sus divisores o restablecer el diseño desde Ventana → Restablecer diseño.",
    targetAnchor: "menubar",
    shortcuts: ["F1 Tutorial", "Ctrl+K Comandos", "Ctrl+B Inspector"]
  },
  {
    id: "hierarchy",
    title: "Jerarquía de Escena",
    subtitle: "Árbol completo de objetos y escenas",
    description:
      "Gestiona tus escenas, personajes VRM, accesorios acoplados a huesos, luces dinámicas y colisionadores desde un solo árbol. Filtra objetos por nombre, oculta accesorios o duplica personajes al instante.",
    tip: "Haz clic en un personaje o accesorio en la Jerarquía para seleccionarlo y vincular automáticamente el gizmo 3D.",
    targetAnchor: "hierarchy",
    shortcuts: ["Ctrl+D Duplicar", "Supr Eliminar"]
  },
  {
    id: "toolbar",
    title: "Herramientas de Transformación y Precisión",
    subtitle: "Control exacto con gizmos 3D",
    description:
      "Cambia entre modo Selección, Mover, Rotar y Escalar. Alterna entre coordenadas Local y Global, activa el ajuste a cuadrícula (Snap) con pasos configurables y ajusta el tamaño del gizmo según tu comodidad.",
    tip: "Usa el botón Enfocar (F) para encuadrar suavemente el avatar o accesorio seleccionado en cualquier ángulo.",
    targetAnchor: "toolbar",
    shortcuts: ["Q Seleccionar", "W Mover", "E Rotar", "R Escalar", "X Local/Global", "G Snap", "F Enfocar"]
  },
  {
    id: "viewport",
    title: "Viewport 3D y Cámara",
    subtitle: "Control visual y telemetría GPU",
    description:
      "Navega la escena orbitando con el ratón. Desde los controles superiores del viewport puedes mostrar u ocultar la rejilla 3D, los colisionadores wireframe, el HUD de rendimiento (FPS, draw calls, triángulos) y ajustar el FOV y la velocidad de cámara.",
    tip: "Arrastra y suelta archivos .VRM, .GLB, .VRMA, .WEBM, audio u .ONNX directamente sobre el viewport para importarlos.",
    targetAnchor: "viewport",
    shortcuts: ["Arrastrar + Izq. Orbitar", "Rueda Zoom", "Arrastrar + Der. Panear"]
  },
  {
    id: "inspector",
    title: "Inspector de Componentes",
    subtitle: "Avatar, Escena/FX, Cinemáticas, Diálogos e IA",
    description:
      "El panel derecho reúne todos los módulos del motor según la pestaña activa: estudio de personajes (huesos, poses, expresiones y shaders GLSL), iluminación/post-FX/físicas, secuenciador de cinemáticas, editor híbrido de diálogos y lógica con FSM/IA neuronal.",
    tip: "Usa los presets libres en la pestaña Recursos para probar avatares VRM, animaciones VRMA y modelos GLB en un clic.",
    targetAnchor: "inspector",
    highlightTab: "character",
    shortcuts: ["Ctrl+Z Deshacer", "Ctrl+Shift+Z Rehacer"]
  },
  {
    id: "bottom-dock",
    title: "Consola, Recursos y Atajos",
    subtitle: "Diagnóstico en vivo y flujo rápido",
    description:
      "Supervisa los mensajes del motor y posibles errores de carga en la Consola con filtros por nivel. Cambia a Recursos para aplicar archivos importados rápidamente o consulta la pestaña Atajos para recordar cada tecla.",
    tip: "Puedes plegar el panel inferior para ganar más área en el viewport y volver a abrirlo desde el menú Ventana.",
    targetAnchor: "bottom-dock"
  },
  {
    id: "play-controls",
    title: "Playtest en Vivo y Exportación",
    subtitle: "Prueba y publica tu juego",
    description:
      "Pulsa Jugar VN para probar tu novela visual a pantalla completa o 3ª Persona para recorrer la escena con WASD. También puedes activar la simulación de IA/FSM en vivo y exportar tu juego en HTML único, ZIP web o carpeta ejecutable.",
    tip: "Durante el modo Jugar, los paneles del editor se ocultan automáticamente para ofrecer la experiencia final del jugador.",
    targetAnchor: "play-controls",
    shortcuts: ["WASD Mover en 3ª Persona", "Shift Correr", "Espacio Saltar / Avanzar VN"]
  }
];

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export function hasCompletedTutorial(storage?: StorageLike | null): boolean {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return false;
  try {
    return store.getItem(TUTORIAL_STORAGE_KEY) === "done";
  } catch {
    return false;
  }
}

export function markTutorialCompleted(
  completed: boolean,
  storage?: StorageLike | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    if (completed) {
      store.setItem(TUTORIAL_STORAGE_KEY, "done");
    } else {
      store.removeItem(TUTORIAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function getNextTutorialStepIndex(
  current: number,
  delta: number,
  total: number = TUTORIAL_STEPS.length
): number {
  if (total <= 0) return 0;
  const next = current + delta;
  if (next < 0) return 0;
  if (next >= total) return total - 1;
  return next;
}

export function getTutorialStepsForGenre(genre?: ProjectGenre): TutorialStep[] {
  if (!genre) return TUTORIAL_STEPS;

  return TUTORIAL_STEPS.map((step) => {
    if (genre === "rpg_3d") {
      if (step.id === "welcome") {
        return {
          ...step,
          subtitle: "Flujo recomendado para RPG 3D",
          description:
            "Tu proyecto RPG 3D combina exploración en 3ª persona, colisionadores, NPCs con FSM, misiones y variables (HP/MP/oro/nivel). Todo se organiza en Jerarquía, Viewport 3D, Inspector y Consola."
        };
      }
      if (step.id === "inspector") {
        return {
          ...step,
          subtitle: "Escena, Colisionadores, NPCs e IA",
          description:
            "Haz clic directamente en personajes, luces o colisionadores dentro del viewport 3D (o en la Jerarquía) para editarlos en el Inspector. Gestiona variables RPG, misiones, eventos de proximidad y FSM en Lógica/IA.",
          highlightTab: "gameplay"
        };
      }
      if (step.id === "play-controls") {
        return {
          ...step,
          subtitle: "Prueba tu RPG en 3ª Persona",
          description:
            "Pulsa 3ª Persona para recorrer la escena con WASD + Shift + Espacio y activar el evento de proximidad del Guía. Activa el botón IA para probar las máquinas de estado (FSM) en vivo."
        };
      }
    } else if (genre === "vn_3d") {
      if (step.id === "welcome") {
        return {
          ...step,
          subtitle: "Flujo recomendado para Novela Visual 3D",
          description:
            "Tu proyecto VN 3D prioriza escenarios expresivos, poses y expresiones VRM, cámaras cinemáticas y diálogos ramificados con decisiones y lip-sync."
        };
      }
      if (step.id === "inspector") {
        return {
          ...step,
          subtitle: "Personaje, Diálogos y Cinemáticas",
          description:
            "Edita tu guion en modo Visual, Grafo, DSL o JSON desde Diálogos, encadena tomas en Cinemát. y personaliza avatares, accesorios y shaders desde Avatar.",
          highlightTab: "dialogue"
        };
      }
    } else if (genre === "blank") {
      if (step.id === "welcome") {
        return {
          ...step,
          subtitle: "Proyecto limpio desde cero",
          description:
            "Tu escena comienza completamente vacía para darte libertad total. Añade personajes, escenarios GLB o luces dinámicas cuando quieras desde la Jerarquía o Recursos."
        };
      }
      if (step.id === "inspector") {
        return {
          ...step,
          tip: "Empieza añadiendo un personaje con el botón '+' de la Jerarquía o elige un escenario en Escena/FX."
        };
      }
    }
    return step;
  });
}
