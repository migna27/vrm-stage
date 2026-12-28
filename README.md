# VRMStage

**VRMStage** es un motor de videojuegos 3D de escritorio enfocado en personajes **VRM**, diseñado para ser tan sencillo de usar como crear una novela visual e incluir un **Editor de Personajes** que va más allá de VRoid.

## Capacidades

### Fase 1 — Estudio VRM, Shaders, Físicas y Cinemáticas
- **Editor de Personajes VRM & Biblioteca de Recursos**:
  - Importa avatares `.vrm` (VRM 0.x y 1.0), accesorios/escenarios `.glb`/`.gltf`, animaciones `.vrma`, videos `.webm/.mp4`, texturas y modelos `.onnx` por *drag & drop* o selector nativo.
  - **Acoplamiento a cualquier hueso VRM (*Bone Attachments*)**: adjunta accesorios `.glb`, primitivas estilizadas (halo, espada, alas, cuernos, orejas, visor, orbe, capa), **emisores de partículas** o **luces dinámicas** directamente a 20 huesos estándar (`head`, `chest`, `leftHand`, `rightHand`, `hips`, etc.).
  - **Expresiones VRM y Presets**: ajusta *blendshapes* en vivo y guarda presets propios.
  - **Shaders y Materiales**: shaders estilizados (*Original MToon*, *Rim Glow*, *Holograma*, *Neón/Emisivo*, *Cristal*, *Toon*) o editor de **Custom GLSL** en vivo.
- **Sistema de Físicas**:
  - Control global de **VRM SpringBones** (viento y gravedad).
  - **Física secundaria de resorte** activable en cualquier accesorio acoplado a un hueso.
  - `IPhysicsWorld` extensible con gravedad y colisiones del escenario.
- **Iluminación, Escenarios 3D y Efectos**:
  - Cielo atmosférico procedural (resplandor de horizonte, halo solar/lunar y estrellas nocturnas).
  - **4 escenarios base 3D estilizados** en 1 clic: *Plaza Cyber*, *Jardín Torii*, *Estudio Foto* y *Grilla Mínima*.
  - Auto-optimización, apoyo en `y = 0` y normalización de escala para escenarios `.glb` con reporte de mallas y triángulos.
  - Iluminación de 3 puntos (*Key* con sombras + *Fill* + *Rim* anime) + luces dinámicas + 5 presets + post-procesado GPU (*Bloom*).
- **Controladores, Cinemáticas Encadenadas y Diálogos Híbridos**:
  - Modo *Escenario VN* y modo *Exploración 3ª Persona* (WASD + Shift + Espacio).
  - Secuenciador de cinemáticas por pasos (animación/expresión + cámara + efecto + diálogo + video + grabación `.webm`).
  - Editor híbrido: **Bloques Visuales ↔ Grafo Visual ↔ Script DSL ↔ JSON**.

### Fase 2 — Lógica de Juego, Misiones, Eventos, FSM e IA Neuronal
- **Variables, Condiciones, Misiones y Eventos (`QuestEventSystem`)**:
  - Variables tipadas (`string | number | boolean`) con vista inicial y en vivo.
  - Misiones con objetivos manuales o **auto-completables ligados a variables** y recompensas automáticas.
  - Reglas de eventos con disparadores (`on_scene_start`, `on_variable_change`, `on_proximity`, `on_dialogue_end`, `on_quest_completed`, `on_fsm_state`, `manual`), condiciones y acciones con botón **Probar**.
  - Nodos de juego integrados en Diálogos y DSL (`@set`, `@add`, `@if ... goto ... else ...`, `@quest start|objective|complete`) y decisiones condicionales.
  - **Quest Tracker HUD** y notificaciones de juego integrados en el Editor (`Jugar VN`) y en `apps/player`.
- **Máquinas de Estado Pre-hechas (FSM)**:
  - 5 plantillas listas en 1 clic: *NPC Amigable*, *Patrulla Guardia*, *Compañero Seguidor*, *Artista Escenario* e *Híbrido Neuronal*.
  - Simulación en vivo con preservación de posición de NPCs y botón de reinicio.
- **Redes Neuronales Pequeñas (`NeuralBehaviorRuntime`)**:
  - **MLP integrado** sin archivos externos (3 personalidades: *Compañero Curioso*, *NPC Tímido*, *Artista Energético*).
  - **Soporte `.onnx` real** vía `onnxruntime-web` (WebGPU con fallback WASM, carga diferida/lazy) con ejemplo PyTorch → ONNX incluido.
  - **Telemetría en vivo** con vector sensorial (6 entradas), barras de probabilidad de acciones y latencia en `ms`.

### Arquitectura de UI y Patrones de Diseño
- **Command / Memento Pattern (`CommandHistory.ts`)**: Historial Undo/Redo (`Ctrl+Z`, `Ctrl+Shift+Z` / `Ctrl+Y`) con agrupación temporal de sliders para revertir cambios con precisión.
- **Paleta de Comandos (`CommandPalette.tsx`, `Ctrl+K`)**: Acceso rápido por teclado a paneles, cámara, iluminación, escenarios, plantillas, gizmos 3D, Undo/Redo y simulación.
- **Facade / Provider (`EngineContext.tsx`)**: Encapsula el ciclo de vida y suscripciones de `VRMStageEngine` eliminando *prop-drilling* entre `App.tsx` y los paneles del estudio.
- **Registry / Strategy (`PanelRegistry.tsx`)**: Registro declarativo de los 6 paneles del estudio (`Avatar`, `Recursos`, `Escena/FX`, `Cinemát.`, `Diálogos`, `Lógica/IA`).
- **Primitivas Reutilizables (`StudioPrimitives.tsx`)**: Componentes `StudioCard`, `StudioSectionTitle`, `StudioSlider`, `StudioColorPicker`, `StudioSegmentedControl`, `StudioBadge` y `Vec3ControlGroup`, más barra lateral colapsable (`Ctrl+B`).

### Catálogo Integrado de Presets Reales de Uso Libre (15 recursos)
Disponible en `Recursos → Presets Libres` con filtro por categoría, búsqueda, badges de licencia y botón **Aplicar** en 1 clic (solo el clip ligero `test.vrma` de 12 KB se empaqueta localmente en `public/presets/`; los modelos grandes se cargan vía CDN CORS-friendly):

| Categoría | Recursos | Licencias | Créditos / Fuente |
|---|---|---|---|
| **Avatares `.VRM` (3)** | *Seed-san (VRM 1.0)*, *VRM 1.0 Sample*, *Sendagaya Shibu (Ligero)* | `VRM Public License 1.0`, `MIT`, `CC0-1.0` | VirtualCast, pixiv Inc., VRoid CC0 |
| **Animaciones `.VRMA` (6)** | *Demo Oficial (Offline)*, *Relax*, *Goodbye*, *Clapping*, *Jump*, *Thinking* | `MIT` | pixiv Inc., tk256ailab |
| **Props / Escenarios `.GLB` (6)** | *Lantern*, *SciFiHelmet*, *BoomBox*, *WaterBottle*, *ChairDamaskPurplegold*, *Fox* | `CC0-1.0`, `CC-BY-4.0` | Khronos `glTF-Sample-Assets` (Microsoft, Wayfair, tomkranis, AsoboStudio) |

### Fase 3 — Gizmos 3D, Grafo Visual de Nodos y Plantillas por Género
- **Gizmos 3D Interactivos (`TransformGizmo.ts`)**: `TransformControls` directamente en el viewport sobre el **Avatar** o el **Accesorio acoplado** (`W` Mover, `E` Rotar, `R` Escalar, `Esc` Ocultar), sincronizados con Undo/Redo y desactivando `OrbitControls` al arrastrar.
- **Grafo Visual Interactivo (`VisualNodeGraph.tsx`)**: Lienzo SVG+HTML con pan/zoom, layout por capas BFS y flechas etiquetadas para:
  - **Diálogos** (`Diálogos → Grafo`): inspección visual de líneas, decisiones, saltos, ramas y misiones.
  - **FSM en vivo** (`Lógica/IA → FSM / IA`): resalta en verde pulsante el estado activo y permite forzar transiciones con clic durante la simulación IA.
- **4 Plantillas de Proyecto en 1 Clic (`TemplatePickerModal.tsx`)**: *Novela Visual 3D Anime*, *Exploración 3ª Persona*, *Estudio Showcase VRM* y *Laboratorio IA Neuronal*.
- **Escritorio Tauri v2 (`apps/editor/src-tauri`)**: comandos nativos `load_project_json`, `save_project_json`, `save_binary_file` y `export_playable_project` + runtime jugable independiente (`apps/player`).

### Fase 4 — Audio WebAudio, Multi-Escena, Guardado, Estudio de Poses y Exportación
- **Sistema de Audio WebAudio (`AudioManager.ts`)**:
  - Sintetizador procedural **BGM** (4 presets: *Anime Chill*, *Pulso Cyber*, *Brisa Santuario*, *Tensión Dramática*) + importación y reproducción de pistas `.mp3/.wav/.ogg/.m4a`.
  - **7 presets SFX** (`chime`, `confirm`, `select`, `quest_complete`, `magic_sparkle`, `whoosh`, `footstep`), **Voice Blips** durante el typewriter de la Novela Visual, directivas DSL `@bgm`/`@sfx`, botón de silencio y comando en `Ctrl+K`.
- **Gestor Multi-Escena y Transiciones (`@scene`)**:
  - Crea, duplica, elimina y cambia entre escenas desde la barra superior o `Ctrl+K`.
  - Transiciones con fundido (`fade_black` / `fade_white`) mediante nodos de diálogo `@scene` o acciones `change_scene` en eventos.
- **Guardado / Carga en 4 Ranuras (`SaveGameManager.ts`)**:
  - Persistencia en `localStorage` (con respaldo automático en memoria para tests headless) de escena activa, posición de diálogo, variables, misiones y estado de personajes.
  - Modal **Guardar / Cargar** integrado en el Editor (`Jugar VN`) y en `apps/player` (incluye botón **Continuar (Cargar Partida)** en pantalla de título y toggle **Audio ON/OFF**).
- **Estudio de Poses VRM (`poses.ts` + `CharacterStudioPanel`)**:
  - **6 presets de pose** (*Neutral*, *Postura Heroica*, *Saludo Alegre*, *Pensativo*, *Sentado Relax*, *Corte Acción*), edición de **11 huesos** (`X/Y/Z` en grados, aplicados antes del *lerp* para evitar deriva) y guardado de poses personalizadas.
- **Colisiones Visuales del Escenario (`LightingAndEffects.ts`)**:
  - Editor de cajas y esferas en `Escena/FX` con visualización **wireframe 3D** en tiempo real (se oculta automáticamente durante `Jugar VN`).
- **Diagnóstico de Exportación y Lanzador HTML (`ExportModal.tsx`)**:
  - Chequeo en vivo (`validateProject`) de errores y advertencias antes de exportar + exportación de lanzador portable `.launcher.html` con el manifiesto embebido.

## Desarrollo rápido

```bash
pnpm install
pnpm test
pnpm dev          # Editor en navegador (desarrollo rápido)
pnpm tauri:dev    # Aplicación de escritorio nativa Tauri v2
pnpm build        # Compilar paquetes, editor y player jugable
```
