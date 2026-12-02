# 🔒 LockTest v7 — El reproductor de referencia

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
   maquinaria de pausa muda.
4. **`setPositionState`** con throttle ~1 Hz, position clamped, **congelado
   durante la pausa muda** (fijación única con la duración de la pista
   pausada). **NUNCA `navigator.audioSession.type`** (interfiere con la
   sesión nativa).
5. **La pausa ES la pausa muda**: `enterMutePause` (`muted=true` +
   `savedTime` + UI/positionState congelados — el elemento **nunca se
   detiene**, el proceso web nunca se suspende) y `exitMuteResume` (seek al
   segundo exacto + unmute, sin `play()` que iOS pueda bloquear). El botón
   ⏯ de la app y los handlers `pause`/`play` del lock screen usan esta vía.
   Guard del wrap durante la muda: no avanza, no cuenta.
6. **Rescate de mejor esfuerzo** (ventana de gracia): si iOS pausa el
   elemento **nativamente** en oculto (`pause` con `visibilityState
   hidden`), swap a `silence.wav` + `play()` con reintentos acotados
   (8 intentos, 0,25 s → 30 s). Si revive: silencio sonando = pausa falsa y
   el ▶ del lock screen reanudará. Si no revive, lo cubre el punto 7.
7. **Gestión elegante de la puerta de un sentido** (la única limitación
   conocida, hecha estado de primera clase): al volver a primer plano o en
   cualquier repintado, el estado de "muerte nativa" (elemento pausado de
   verdad, sin pausa del usuario, y **conservando su `currentTime`**) se
   convierte en **pausa limpia**: `userPaused=true` por la vía muda con
   `savedTime = player.currentTime` (sin unmute si no estaba muteado), UI
   en pausa y el ⏯ grande listo. Desbloquea, pulsa ▶ y reanuda **por el
   segundo exacto**.
8. **Estructura de app**: `TRACKS` + cola + shuffle/repeat + seek bar (flag
   `dragging`) + lista de cola + pantalla now-playing. **`setSrc()` es la
   ÚNICA vía de asignación de src** — el seam donde la app real enchufa su
   caché → blobs.
9. **Persistencia: la justa (nada)**. Sin contadores, log ni veredictos;
   las claves viejas del kit (`locktest-fakepause`, `locktest-pausemode`,
   `locktest-source`, `locktest-element`, `locktest-log`,
   `locktest-counters`) se borran al arrancar y localStorage queda limpio.
10. **`window.__locktest`**: hook OCULTO de depuración —
    `{ playTrack, next, prev, seek, enterMutePause, exitMuteResume, player,
    state }`.

## Validado en el iPhone

| Comportamiento | iPhone |
|---|---|
| Avance automático de cola con el móvil bloqueado (wrap) | ✓ |
| ⏭/⏮ del lock screen con semánticas reales | ✓ |
| Reproducción en background (pestaña y PWA instalada) | ✓ |
| Pausa muda (⏸ de la app o del widget; el elemento nunca se detiene) | ✓ |
| Scrubber del lock screen (`seekto` clamped) | ✓ |
| Reanudación por el segundo exacto | ✓ — también tras muerte nativa, vía la gestión elegante |

**La única limitación conocida**: el ⏸ del lock screen en background
profundo puede no llegar a la página (la puerta de un sentido de iOS). La
gestión elegante lo cubre: se convierte en pausa limpia, el usuario
desbloquea, pulsa play y la pista sigue por el segundo exacto. Se ve
intencional, no rota.

## Cómo lo hereda la app real

- **Tonos → biblioteca**: `TRACKS` pasa a ser la biblioteca del usuario.
- **Red → caché**: el cuerpo de `setSrc()` pasa de la URL de red a la caché
  de la app (Cache API → blob URLs) — no cambia nada más.
- **Cola → playlists**: `queue` + `shuffleOn`/`repeatMode` ya son el modelo
  de listas del reproductor.

Historia en una línea: v1–v6 fueron el kit de diagnóstico que midió todo
esto — el historial de commits lo conserva.

## Ficheros

| Fichero | Descripción |
|---|---|
| `index.html` | El reproductor completo (HTML + CSS + JS inline, sin dependencias) |
| `manifest.webmanifest` | PWA: standalone, iconos 192/512 |
| `icon-192.png`, `icon-512.png` | Icono de la app (generado por `icons.js`) |
| `icon-a.png` … `icon-d.png` | Artwork por pista (naranja/verde/azul/rojo) |
| `tone-a.wav` … `tone-d.wav` | Tonos de prueba 440/660/392/294 Hz, 20/20/24/16 s (duraciones distintas a propósito) |
| `silence.wav` | 6 s de silencio PCM16 — el corazón del rescate |
| `gen-tone.js`, `icons.js` | Scripts Node de regeneración de assets (no se sirven) |
| `README.md` | Este documento |

Para regenerar los assets: `node gen-tone.js && node icons.js`.
