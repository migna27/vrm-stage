# VRMStage

**VRMStage** es un motor de videojuegos 3D de escritorio enfocado en personajes **VRM**, pensado para crear **Novelas Visuales 3D** y **RPGs 3D** desde una interfaz tipo *game engine* limpia y directa.

## Características principales

- **Ventana de Proyectos y Guardado Persistente**:
  - Arranca en un **Hub de Proyectos** (sin proyectos demo forzados) con búsqueda, filtros por género, miniaturas automáticas, duplicado, renombrado, eliminación confirmada e importación/exportación **`.vrmproj.json`** y respaldos portables **`.vrmstage.zip`** (proyecto + recursos locales + miniatura).
  - Asistente de creación con bases limpias para **Novela Visual 3D**, **RPG 3D** y **Proyecto en blanco** (más ejemplos opcionales), guardado con `Ctrl+S` y autoguardado persistente en `IndexedDB` (incluyendo assets locales).
- **Estudio de Personajes VRM**:
  - Importa avatares `.vrm` (0.x y 1.0), props/escenarios `.glb`/`.gltf`, animaciones `.vrma`, audio `.mp3/.wav/.ogg/.m4a`, video `.webm/.mp4`, texturas y modelos `.onnx`.
  - **Bone Attachments**: acopla accesorios `.glb`, primitivas estilizadas, partículas o luces dinámicas a 20 huesos estándar del esqueleto VRM.
  - **Estudio de Poses y Expresiones**: 6 presets de pose, ajuste de 11 huesos en vivo, *blendshapes*, presets faciales personalizados y **lip-sync por amplitud de audio**.
  - **Shaders y Físicas**: *Original MToon*, *Rim Glow*, *Holograma*, *Neón*, *Cristal*, *Toon* y editor **Custom GLSL**, más *SpringBones* globales y física secundaria en accesorios.
- **Escenas, Iluminación y Editor 3D**:
  - Espacio de trabajo estilo **Game Engine** acoplable y redimensionable: barra de menús y herramientas, **Jerarquía de Escena**, **Viewport 3D** con HUD GPU, **Inspector**, **Consola / Timeline / Recursos / Atajos** y **Tutorial guiado adaptativo** (`F1`).
  - 4 escenarios base estilizados (*Plaza Cyber*, *Jardín Torii*, *Estudio Foto*, *Grilla Mínima*), cielo procedural, iluminación de 3 puntos, luces dinámicas, *Bloom*, rejilla 3D y colisionadores wireframe.
  - **Objetos / Props 3D de escena**: 8 props estilizados integrados (*Cofre*, *Cristal*, *Portal*, *Farol*, *Árbol Sakura*, *Mesa*, *Pilar*, *Caja*) y colocación de modelos `.glb` propios con gizmo 3D, raycasting, shaders rápidos, colisión sólida automática y **estados animados** (`normal`, `abierto`, `activado`, `oculto`) persistidos en el guardado.
  - **Selección directa 3D (raycasting)**, **Inspector de Transformada fijo** (`Posición / Rotación / Escala / Radio`), **ViewCube de ejes 3D**, **marcadores de cámara por escena** y **gizmos de precisión** para personajes, accesorios, props, luces dinámicas, colisionadores y triggers (`Q/W/E/R`, `X` Local/Global, `G` Snap, `F` Enfocar, `Ctrl+D` Duplicar, FOV y velocidad de cámara).
  - **Multi-escena** (`@scene`), **Undo/Redo** (`Ctrl+Z` / `Ctrl+Shift+Z`) y **paleta de comandos** (`Ctrl+K`).
- **Narrativa, Cinemáticas y Audio**:
  - Editor híbrido sincronizado: **Bloques Visuales ↔ Grafo Visual ↔ Script DSL ↔ JSON**, con **gestor de múltiples guiones** por proyecto (crear, duplicar, renombrar, eliminar y asignar diálogo inicial por escena).
  - Interpolación dinámica `{var}` / `{item:id}` en diálogos, opciones y avisos, **auto-cámara por línea** (`cam=`), nodos `@prop` / `@battle` y **voz por línea con lip-sync** aislado por personaje (más *voice blips* automáticos).
  - Modo **Novela Visual** con *Auto*, *Skip*, *Historial (Backlog)*, atajos de teclado (`Espacio`/`Enter`, `1`–`9`, `Esc`) y **4 ranuras de guardado**.
  - Modo **3ª Persona** con teclado (`WASD` + `Shift` + `Espacio` + `E`), **Gamepad** y **controles táctiles**.
  - **Timeline visual multipista de cinemáticas** (`Cámara`, `Animación`, `Diálogo`, `FX/Luz`, `Otros`), **“Jugar desde aquí”** (escena actual o nodo de diálogo) y grabación a `.webm`.
  - Audio WebAudio con 4 pistas BGM procedurales, pistas importadas, 7 SFX y *voice blips* (`@bgm`, `@sfx`).
- **Lógica de Juego, RPG e IA**:
  - Variables tipadas, misiones con objetivos auto-completables, **barra de progreso de misiones**, reglas de eventos y *Quest Tracker HUD*.
  - **Props ↔ Triggers interactivos en 1 clic** (cofres abribles, cristales de curación/guardado rápido, portales y objetos recogibles) con **condiciones y candado** (`lockedMessage`, requisito de ítems/variables sin consumir `once`), **marcador flotante 3D `[E]`**, **pop-ups de ítems**, **base de ítems RPG**, inventario/mochila y **HUD de estadísticas** (`HP/MP/Oro/Nivel`) tanto en editor como en el player exportado (`@give_item`, `@remove_item`, `@if item:<id>`).
  - **Combate RPG 3D por turnos, Equipo (`ATK`/`DEF`) y Subida de Nivel**: encuentros configurables (`Atacar`, `Habilidades` con MP, `Defender` +MP, `Mochila` en batalla y `Huir`), bonos de equipo equipable persistidos en los slots de guardado, recompensas de EXP/Oro/Ítems y **subida de nivel automática** (`@battle <id>`).
  - **FSM** pre-hechas (5 plantillas) con grafo visual en vivo y **redes neuronales** (MLP integrado + soporte `.onnx` vía `onnxruntime-web`).
- **Exportación de Juegos**:
  - **Ajustes del Juego y Temas UI**: portada personalizada (título, subtítulo, autor, imagen de portada), 4 temas visuales (`Cristal Nocturno`, `Novela Sakura`, `Crónica RPG`, `Cyber Neón`), disposición de diálogo, opacidad y velocidad de texto, además de menú de **Opciones** integrado en el player (volúmenes BGM/SFX, velocidad, pantalla completa y volver al título).
  - **HTML Único (`.html`)**: juego offline autocontenido con motor, proyecto y assets embebidos en base64.
  - **Paquete Web / itch.io (`.zip`)**: `index.html`, `project.vrmproj.json`, `assets/` y lanzadores para Windows, macOS y Linux.
  - **Carpeta Jugable (Escritorio)**: bundle completo con runtime integrado, `Jugar-Offline.html` y diagnóstico previo (`validateProject`).
- **App de Escritorio y Actualizaciones Automáticas**:
  - Construida con **Tauri v2** para Linux (`.deb`/`.AppImage`), Windows (`.exe`/`.msi`) y macOS (`.dmg`).
  - Auto-updater firmado (**Ed25519**) conectado a [GitHub Releases](https://github.com/migna27/vrm-stage/releases) (`latest.json`) para actualizar sin entrar al repositorio.

## Catálogo de Presets Libres

Disponible dentro del editor en `Recursos → Presets Libres` (15 recursos con filtro y aplicación en 1 clic):

| Categoría | Recursos | Licencias | Fuente |
|---|---|---|---|
| **Avatares `.VRM` (3)** | Seed-san, VRM 1.0 Sample, Sendagaya Shibu | `VRM Public License 1.0`, `MIT`, `CC0-1.0` | VirtualCast, pixiv Inc., VRoid CC0 |
| **Animaciones `.VRMA` (6)** | Demo Oficial (offline), Relax, Goodbye, Clapping, Jump, Thinking | `MIT` | pixiv Inc., tk256ailab |
| **Props / Escenarios `.GLB` (6)** | Lantern, SciFiHelmet, BoomBox, WaterBottle, ChairDamaskPurplegold, Fox | `CC0-1.0`, `CC-BY-4.0` | Khronos `glTF-Sample-Assets` |

## Estructura del Repositorio

```text
apps/
  editor/            # Estudio VRMStage (React + Vite + Tauri v2)
  player/            # Runtime jugable independiente (dist y singlefile)
packages/
  project-schema/    # Tipos, validación, DSL VRMStory, plantillas y presets
  engine-core/       # Motor Three.js/VRM, audio, físicas, FSM, IA y guardado
scripts/
  prepare-player-runtime.mjs
```

## Desarrollo

```bash
pnpm install
pnpm dev          # Editor en navegador
pnpm dev:player   # Runtime jugable independiente
pnpm typecheck    # Verificación de tipos
pnpm test         # Tests unitarios (Vitest)
pnpm build        # Compilar paquetes, runtimes del player y editor
pnpm tauri:dev    # App de escritorio Tauri v2
pnpm tauri:build  # Generar instaladores nativos
```
