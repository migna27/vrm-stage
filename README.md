# VRMStage

**VRMStage** es un motor de videojuegos 3D de escritorio enfocado en personajes **VRM**, diseñado para ser tan sencillo de usar como crear una novela visual e incluir un **Editor de Personajes** que va más allá de VRoid.

## Capacidades (Fase 1)

- **Editor de Personajes VRM & Biblioteca de Recursos**:
  - Importa avatares `.vrm` (VRM 0.x y 1.0), accesorios/escenarios `.glb`/`.gltf`, animaciones `.vrma` y texturas por *drag & drop* o selector nativo.
  - **Acoplamiento a cualquier hueso VRM (*Bone Attachments*)**: adjunta accesorios `.glb`, primitivas estilizadas (halo, espada, alas/orbes, cuernos), **emisores de partículas** o **luces dinámicas** directamente a cualquier hueso (`head`, `chest`, `leftHand`, `rightHand`, `hips`, etc.).
  - **Expresiones VRM y Presets**: ajusta *blendshapes* en vivo y guarda presets propios.
  - **Shaders y Materiales**: aplica shaders estilizados (*Original MToon*, *Holograma*, *Neón/Emisivo*, *Cristal*, *Rim Glow*) o edita **Custom GLSL** con uniforms en vivo.
- **Sistema de Físicas**:
  - Control global de **VRM SpringBones** (viento y gravedad).
  - **Física secundaria de resorte** activable en cualquier accesorio acoplado a un hueso.
  - `PhysicsWorld` extensible con gravedad y colisiones del escenario (preparado para Rapier 3D en Fase 2).
- **Iluminación y Efectos**:
  - Iluminación de 3 puntos (*Key Light* con sombras + *Fill/Hemisphere* + *Rim Light* anime) + luces dinámicas + 5 presets en 1 clic.
  - Post-procesado GPU (*Bloom*, tono cinematográfico, viñeta) y partículas 3D (escena y huesos).
- **Controladores, Cinemáticas Encadenadas y Diálogos Híbridos**:
  - Modo *Escenario VN* y modo *Exploración 3ª Persona* (WASD + Shift + Espacio).
  - Secuenciador de cinemáticas por pasos (animación/expresión + cámara + efecto + diálogo + grabación `.webm`).
  - Editor híbrido: **Bloques Visuales ↔ Script DSL ↔ JSON**.
- **Escritorio con Tauri v2 + Exportador Jugable (`apps/player`)**.

## Desarrollo rápido

```bash
pnpm install
pnpm test
pnpm dev          # Editor en navegador (desarrollo rápido)
pnpm tauri:dev    # Aplicación de escritorio nativa Tauri v2
pnpm build        # Compilar paquetes, editor y player jugable
```
