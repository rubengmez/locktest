# 🔒 LockTest v8 — El reproductor de referencia

El reproductor web de referencia para la **app PWA sin firmar**: todo lo que
el iPhone objetivo ya validó, consolidado en una **única vía de ejecución —
la receta congelada**. Sin kit de diagnóstico, sin modos, sin telemetría:
reproduce, bloquea el móvil y la cola sigue viva.

Autocontenido: un HTML + cuatro tonos + un silencio + seis PNG (generados por
scripts Node sin dependencias), paths relativos, sin build step.

## LA receta (congelada — la única vía)

1. **`<audio id="player" preload="auto" loop>` directo en el HTML.** Sin
   `<video>` y sin swap de arranque: iOS dibuja controles de **música**
   (⏮⏭) según el *tipo* de elemento, y el elemento de una app de música es
   `<audio>`.
2. **`loop=true` SIEMPRE + avance automático SOLO por detección de wrap en
   `timeupdate`** (`lastTime > dur*0.8 && cur < dur*0.2`, relativo a
   `player.duration`, nunca a una constante), respetando shuffle/repeat.
3. **`registerHandlers()` re-ejecutado en CADA `playing`** (iOS ignora
   registros previos a "Now Playing"): metadata por pista
   (título/artista/álbum/artwork `icon-a/b/c/d`) + `nexttrack`/
   `previoustrack` con semánticas reales de cola + `seekto` clamped +
   `seekbackward`/`seekforward` a `null` (sin esto, iOS dibuja ±10 s en vez
   de ⏮⏭). Los handlers `pause`/`play` **no son nativos puros**: van a la
   maquinaria del silent hold (⏸ = hold, ▶ = resume, y un `pause` DURANTE
   el hold se INVIERTEN en resume — flip-flop de AirPods).
4. **`setPositionState`** con throttle **~2 s** (v8: el flooding de
   timeupdate hace que iOS resetee los botones del lock screen a «15 15»),
   position clamped, **congelado durante el hold** (fijación única con la
   duración de la pista pausada). **NUNCA `navigator.audioSession.type`**
   (interfiere con la sesión nativa).
5. **La pausa ES el silent hold** (v8, patrón ajaxsys): `enterSilentHold`
   guarda `savedTime` y hace swap a un WAV silencioso **generado en
   memoria** (2 s · 8000 Hz · PCM16 mono · muestras a cero → objectURL
   cacheado — CERO red) + `play()` DENTRO del gesto: el elemento **nunca
   se pausa** (silencio AUDIBLE para el pipeline). Triple-Lock:
   `playbackState='paused'`, metadata de la pista pausada RETENIDA y
   posición pinada UNA vez. A los 5 min: **pausa dura**
   (`player.pause()` REAL, batería). `resumeFromSilence` vuelve a la
   pista por el segundo exacto. El ⏯ de la app y los handlers
   `pause`/`play` del lock screen usan esta vía. Guard del wrap durante
   el silencio: no avanza, no cuenta.
6. **Rescate de mejor esfuerzo** (ventana de gracia): si iOS pausa el
   elemento **nativamente** en oculto (`pause` con `visibilityState
   hidden`), swap al WAV silencioso **en memoria** (objectURL, sin red) +
   `play()` con reintentos acotados
   (8 intentos, 0,25 s → 30 s). Si revive: silencio sonando = pausa falsa y
   el ▶ del lock screen reanudará. Si no revive, lo cubre el punto 7.
7. **Gestión elegante de la puerta de un sentido** (la única limitación
   conocida, hecha estado de primera clase): al volver a primer plano o en
   cualquier repintado, el estado de "muerte nativa" (elemento pausado de
   verdad, sin pausa del usuario, y **conservando su `currentTime`**) se
   convierte en **pausa limpia**: `userPaused=true` por la vía silencio
   (`pausedVia='silence'`, sin tocar el elemento) con
   `savedTime = player.currentTime`, UI en pausa y el ⏯ grande listo.
   Desbloquea, pulsa ▶ (`resumeFromSilence`) y reanuda **por el segundo
   exacto**.
8. **Estructura de app**: `TRACKS` + cola + shuffle/repeat + seek bar (flag
   `dragging`) + lista de cola + pantalla now-playing. **`setSrc()` es la
   ÚNICA vía de asignación de src** — el seam donde la app real enchufa su
   caché → blobs.
9. **Persistencia: la justa (nada)**. Sin contadores, log ni veredictos;
   las claves viejas del kit (`locktest-fakepause`, `locktest-pausemode`,
   `locktest-source`, `locktest-element`, `locktest-log`,
   `locktest-counters`) se borran al arrancar y localStorage queda limpio.
10. **`window.__locktest`**: hook OCULTO de depuración —
    `{ playTrack, next, prev, seek, enterSilentHold, resumeFromSilence,
    player, state, setHardPauseTimeoutMs }`.

## v8 — Silent-Hold (patrón ajaxsys)

La v7 pausaba con **mute** (`player.muted = true`, elemento sonando mudo).
El test en el iPhone destapó **dos causas raíz**:

1. **El mute retira Now Playing.** Con el elemento muteado, WebKit
   (`canShowControlsManager()`) deja de tratarlo como elegible: al pausar,
   la **botonera del lock screen DESAPARECE**. La sesión muere de facto
   aunque el elemento siga reproduciéndose.
2. **El fetch de red en el swap invalida el gesto.** Las v2/v3 cambiaban a
   `silence.wav` con un **fetch asíncrono en el momento del ⏸**: el fetch
   invalida el contexto de gesto → `play()` se estanca → sesión muerta.

La v8 adopta el patrón **Single-Track Silent Hold** de
[ajaxsys/pwa-audio-player](https://github.com/ajaxsys/pwa-audio-player)
(licencia **MIT**), con sus `silentWav.ts` y `keepAlive.ts` como referencia
de fidelidad: WAV silencioso **generado en memoria** (2 s, 8000 Hz, PCM
16-bit mono, todas las muestras a cero → `Blob` → objectURL cacheado una
sola vez — **cero fetch**), el elemento **NUNCA se pausa** (swap por
`setSrc` + `play()` dentro del gesto) y la UI se **enmascara** como pausa
con el **Triple-Lock**: `playbackState='paused'`, metadata de la pista
pausada **retenida** (el lock screen muestra la canción, como una app
nativa) y `setPositionState` **pinado** en el segundo exacto.

Máquina de estados: **SILENT_HOLD → PLAYING → HARD_PAUSED**.

- `enterSilentHold` (⏸ de la app, del widget o fin de lista): guarda
  `savedTime`, swap sin pausa, Triple-Lock y **pausa dura a los 5 min**
  (`player.pause()` REAL para batería — iOS ya habrá cerrado la sesión y es
  aceptable; el estado queda como muerte nativa reconciliada y el ▶ de
  primer plano reanuda por el segundo).
- **Flip-flop de AirPods** (de su `keepAlive.ts`): con el hold activo, iOS
  emite acciones `pause` invertidas durante el silencio → se **invierten**
  en resume (cubre también el ⏸ del lock screen pulsado dos veces).
- **Precarga adyacente**: al reproducir, fire-and-forget de la siguiente y
  la anterior — la caché HTTP caliente evita stalls en el próximo
  wrap/swap.
- El rescate de muerte nativa oculta (v7) queda, ahora **también sin red**
  (objectURL en memoria), y `reconcileNativePause` desemboca en la pausa
  limpia vía silencio.

Crédito: patrón y referencia —
[ajaxsys/pwa-audio-player](https://github.com/ajaxsys/pwa-audio-player)
(MIT).

### v9 — Scrubber congelado: pin con rate 0 + re-afirmación periódica

Síntoma medido en iPhone (iOS 27.0.1): durante el hold la **barra del lock
screen no coincidía** con el punto de pausa (aunque el ▶ reanudara por el
segundo exacto). Causa: el pin usaba `playbackRate: 1` — el sistema
**extrapola** la posición con ese rate, y "1" significa "el reloj avanza";
iOS además re-sincroniza con el elemento vivo (que suena el silencio) y pisa
el pin. Fix doble, estándar del MediaSession spec:

1. **Pin con `playbackRate: 0`** en todo estado de pausa (hold, rescate,
   pausa dura, reconciliada, seek durante hold): el reloj queda PARADO.
2. **Re-afirmación periódica (~0,5 Hz)** durante el hold: contra la
   re-sincronización de iOS. Muy por debajo del umbral de "IPC flooding"
   que hace resetear los botones a «15 15» (ajaxsys).

El resume mantiene el seek exacto a `savedTime`; la barra ya no miente
mientras tanto.

### v10 — Ghost timeline: el reloj espejado ES la canción

Medido en iPhone (iOS 27.0.1): tras v9, la barra durante el hold "a veces
se va a 0, a veces al segundo 2" — **la línea temporal del WAV de 2 s**.
Causa raíz documentada: WebKit **espeja el Now Playing desde el reloj del
elemento** (bug 237196 → r293488: el propio WebKit *simula* los
`setPositionState` desde el elemento) — cualquier pin manual es pisado
por el reloj real de lo que está sonando.

Fix: que lo que suena **lleve la línea temporal de la canción**:

1. **Ghost WAV a la duración de la PISTA** (cache por duración, generado
   en memoria — cero red).
2. **Seek del ghost a `savedTime`** tras `loadedmetadata` (vía
   `pendingRestore`): el reloj del elemento YA coincide con tu segundo.
3. **Rate mínimo aceptado** (escalera 0,0625→0,125→0,25→1 sondada en un
   elemento desechable — el spec HTML solo garantiza [0,25–4] y Chromium
   lanza `NotSupportedError` a 0,02, medido en smoke) **+ re-seek
   periódico**: el reloj del ghost vuelve a `savedTime` cada 2 s; la
   deriva entre re-seeks es imperceptible (≤0,5 s en el peor peldaño).
4. En resume/cambio de pista/pausa dura: `playbackRate = 1`.
5. El `seekto` del lock screen durante el hold mueve también el reloj del
   ghost (el scrubber espejado sigue al dedo).

Nota para la app real: el ghost se cachea por duración (una canción de
4 min ≈ 3,8 MB de Blob silencioso; despreciable, y reutilizable).

## Validado en el iPhone

| Comportamiento | iPhone |
|---|---|
| Avance automático de cola con el móvil bloqueado (wrap) | ✓ |
| ⏭/⏮ del lock screen con semánticas reales | ✓ |
| Reproducción en background (pestaña y PWA instalada) | ✓ |
| Pausa silenciosa v8 (silent hold: ⏸ de la app o del widget; el elemento nunca se detiene) | ⏳ pendiente del próximo test en iPhone |
| Scrubber del lock screen (`seekto` clamped) | ✓ |
| Reanudación por el segundo exacto | ✓ — también tras muerte nativa, vía la gestión elegante |

**Las limitaciones conocidas**: el ⏸ del lock screen en background
profundo puede no llegar a la página (la puerta de un sentido de iOS) y la
pausa dura (5 min) cierra la sesión de verdad. Ambas desembocan en la
pausa limpia: el usuario desbloquea, pulsa play y la pista sigue por el
segundo exacto. Se ve intencional, no rota.

## Cómo lo hereda la app real

- **Tonos → biblioteca**: `TRACKS` pasa a ser la biblioteca del usuario.
- **Red → caché**: el cuerpo de `setSrc()` pasa de la URL de red a la caché
  de la app (Cache API → blob URLs) — no cambia nada más.
- **Cola → playlists**: `queue` + `shuffleOn`/`repeatMode` ya son el modelo
  de listas del reproductor.

Historia en una línea: v1–v6 fueron el kit de diagnóstico que midió todo
esto; la v7 cerró la receta con la pausa muda; la v8 la sustituye por el
silent hold de ajaxsys. El historial de commits lo conserva.

## Ficheros

| Fichero | Descripción |
|---|---|
| `index.html` | El reproductor completo (HTML + CSS + JS inline, sin dependencias) |
| `manifest.webmanifest` | PWA: standalone, iconos 192/512 |
| `icon-192.png`, `icon-512.png` | Icono de la app (generado por `icons.js`) |
| `icon-a.png` … `icon-d.png` | Artwork por pista (naranja/verde/azul/rojo) |
| `tone-a.wav` … `tone-d.wav` | Tonos de prueba 440/660/392/294 Hz, 20/20/24/16 s (duraciones distintas a propósito) |
| `silence.wav` | 6 s de silencio PCM16 — heredado de v1–v7; la v8 ya NO lo usa (el silencio se genera en memoria) |
| `gen-tone.js`, `icons.js` | Scripts Node de regeneración de assets (no se sirven) |
| `README.md` | Este documento |

Para regenerar los assets: `node gen-tone.js && node icons.js`.
