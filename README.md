# 🔒 LockTest — ¿Sigue vivo tu JavaScript con el iPhone bloqueado?

Kit de diagnóstico **autocontenido** (un HTML + cinco WAV + seis PNG generados
por scripts Node sin dependencias; sin CDN, sin frameworks, sin build step)
que responde a una pregunta concreta de iOS:

> Si el usuario **bloquea el iPhone** mientras un `<audio>` de la página está
> sonando, ¿sigue ejecutándose el JavaScript de la página — en una **pestaña
> de Safari** y en la **PWA instalada** en pantalla de inicio — o se congela
> hasta el desbloqueo?

Está pensado para desplegarse tal cual en un **subdirectorio de GitHub
Pages** (todos los paths internos son relativos) y ejecutarlo a mano un
humano en su iPhone. La respuesta condiciona la arquitectura de una app de
música web: si el JS muere al bloquear, no puedes confiar en saltos de pista
"reales" gestionados por código.

> **v3**: la receta ya está VALIDADA empíricamente en un iPhone real, y el
> kit es ahora además un **reproductor de referencia** completo (cola,
> shuffle/repeat, seek, scrubber del lock screen) — ver la sección
> [v3 — Reproductor de referencia](#v3--reproductor-de-referencia).
>
> **v4**: el elemento pasa a ser **`<video playsinline>`** y el default es
> imitar la **receta de twitch.tv** (metadata y NADA más), con escalera de
> respaldo (⏸ nativa · 🔇 muda · 🤫 silencio), telemetría de la sesión de
> audio y fuente red/**blob** (offline simulado) — ver
> [v4 — Modo Twitch](#v4--modo-twitch-por-qué-funciona-y-cómo-lo-imita-el-kit).

## Qué mide exactamente

Cada pista tiene `loop=true` y su PROPIA duración (v3: 20/20/24/16 s — el
código nunca asume una duración fija). Cuando el loop "salta" de ~final a
0:00 se detecta un **wrap** (en `timeupdate`:
`lastTime > duración*0.8 && currentTime < duración*0.2`). En ese momento el
kit hace "siguiente pista": avanza por la cola de 4 pistas
(`tone-a.wav` 440 Hz, `tone-b.wav` 660 Hz, `tone-c.wav` 392 Hz,
`tone-d.wav` 294 Hz) y sigue sonando. Cuatro tonos distintos → el cambio de
pista se distingue **de oído**, y desde la v3 cada pista tiene además un
artwork de un color distinto en el lock screen.

- Si el JS sigue vivo con el móvil bloqueado, los wraps (y los srcswaps que
  provocan) se registran **mientras la página está oculta**
  (`visibilityState === 'hidden'`).
- Además, el kit registra los botones del **lock screen** (widget Now
  Playing): ⏭ `nexttrack` y ⏮ `previoustrack`, que ejecutan un salto real de
  pista (mismo código que el wrap), y `seekto`.

Todo queda en `localStorage` y sobrevive a recargas:

- `locktest-log` — log de eventos en JSON, **cap 500 entradas**; cada entrada
  es `{type, t: Date.now(), visible: document.visibilityState}`.
- `locktest-counters` — contadores totales/ocultos (persistidos aparte del log
  para que no se pierdan aunque el log llegue a su tope).
- `locktest-pausemode` — (v4) modo de pausa activo: `'twitch' | 'nativa' |
  'muda' | 'silencio'`, default `'twitch'`; migra la clave v3
  `locktest-fakepause` (`'on'` ⇒ silencio, `'off'` ⇒ nativa).
- `locktest-source` — (v4) fuente de audio: `'red' | 'blob'`, default `'red'`.

## La receta técnica que valida

El kit es a la vez **test y plantilla**: implementa la receta completa que
una app de música web debe cumplir para poder saltar de pista con el móvil
bloqueado.

1. **Truco del loop (`loop=true`).** `ended` nunca se dispara y iOS no cierra
   la sesión de audio ("Now Playing") al terminar la pista: el salto a 0:00
   (wrap) es el momento en que la app decide "cambiar de canción"
   (`player.src = otra-pista.wav; player.play()`). Sin loop, el `ended`
   finalizaría la sesión de audio y el lock screen dejaría de controlar la
   página.
2. **Re-registro de handlers en cada `playing`.** iOS ignora los
   `mediaSession.setActionHandler(...)` registrados antes de que el elemento
   fuera "Now Playing", así que `registerHandlers()` se ejecuta en **cada**
   evento `playing` del `<audio>` (y otra vez tras cada swap de src).
3. **`setActionHandler('seekbackward', null)` y `('seekforward', null)`.**
   Desactivarlos explícitamente (envueltos en try/catch) es lo que evita que
   iOS muestre botones de ±10 s en el lock screen **en lugar de** ⏮/⏭.
4. **`navigator.audioSession.type = 'playback'`** (Safari 17+): declara la
   sesión como reproducción de audio para que el sonido sobreviva al
   bloqueo. Con feature-detect y try/catch: silencioso donde no exista.

Extras de `registerHandlers()`: metadata con título según pista
("Pista A — 440 Hz" / "Pista B — 660 Hz"), artista "Lock Test" y artwork
`icon-192.png`.

## Cómo ejecutarlo en el iPhone

### A) Pestaña normal de Safari

1. Abre la URL del kit en Safari.
2. Pulsa **▶ Reproducir** y deja sonar 2 segundos.
3. Bloquea el iPhone (pantalla negra, botón lateral) y espera **60–90 s**.
4. **SIN desbloquear**, mira la pantalla de bloqueo y pulsa **⏭** y **⏮**
   del widget de audio.
5. Desbloquea y lee el veredicto del panel. Anota el resultado.

### B) App instalada (PWA)

1. En Safari: **Compartir → "Añadir a pantalla de inicio" → Añadir**.
2. Abre la app **desde el icono** (no desde Safari) y repite exactamente los
   mismos pasos del apartado A.

> **PISTA VISUAL sin desbloquear:** si estando bloqueado el título del lock
> screen alterna entre "Pista A — 440 Hz" y "Pista B — 660 Hz" (y además se
> oye el cambio de tono), estás en **Mundo A** sin necesidad de desbloquear.

Repite el test **dos veces** (pestaña y app instalada): iOS puede comportarse
distinto en cada modo. Anota ambos resultados.

### Controles de la página (v3/v4)

| Control | Qué hace |
|---|---|
| **⏯** (grande) | Según el modo de pausa: **twitch/nativa** → pausa/reanudación reales (nativas); **silencio** → entra/sale de la pausa falsa; **muda** → mutea sin detener / seek al punto exacto + unmute |
| **⏮** | Semántica real: si la pista lleva > 3 s → reinicia; si no → pista anterior de la cola |
| **⏭** | Siguiente de la cola (wrap al final); con shuffle, aleatoria distinta de la actual |
| **🔀 / 🔁** | Shuffle (aleatorio ≠ actual) y repeat off/todas/una, con estado visible; el avance por wrap los respeta |
| **Seek bar** | Arrastrar = seek de verdad; durante el drag no pelea con `timeupdate` (flag `dragging`); tiempos transcurrido/restante |
| **Cola** | Lista con mini-artwork, título y duración; la actual resaltada; tap = reproducir esa pista |
| **Selector de modo de pausa** (v4) | 📺 Twitch / ⏸ Nativa / 🔇 Muda / 🤫 Silencio — persistido en `locktest-pausemode`, default `twitch` |
| **Selector de fuente** (v4) | 🔗 Red / 💾 Blob (offline simulado) — persistido en `locktest-source`, default `red` |
| **Forzar wrap en 2 s (debug)** | `player.currentTime = duración-2` — para verificar la lógica de wrap en escritorio en segundos, sin esperar la duración real |
| **Reiniciar datos** | Borra log y contadores de `localStorage` |

## Tabla de veredicto

| Señal observada | Veredicto | Arquitectura recomendada |
|---|---|---|
| Wraps mientras oculto > 0 **o** ⏭ nexttrack pulsado mientras oculto > 0 | **MUNDO A ✅ — el JS sigue vivo con el móvil bloqueado**: el botón ⏭ del lock screen funciona | **Pistas sueltas**: un archivo/URL por canción, salto real de pista en el wrap (cambiar `src` + `play()`), lock screen con ⏮⏭ operativos |
| Audio sonando, 60–90 s bloqueado y **0** wraps ocultos (el JS se congela al bloquear) | **MUNDO B ❌ — el JS se congela al bloquear** | **Packs continuos**: una sola pieza larga de audio con las canciones encadenadas y los "saltos" pre-grabados dentro del propio audio; el JS solo decide al vuelo qué fragmento suena |
| Aún no hay ningún bloqueo registrado **con el audio sonando** | Sin datos aún | Pulsa Reproducir y bloquea el iPhone con el tono sonando, espera 60–90 s |

Nota: "mientras oculto" = entrada del log con `visible === 'hidden'`
(pantalla bloqueada o app en segundo plano).

## v2 — Test de pausa falsa

### El problema que resuelve

La v1 dejaba **sin registrar** los handlers `pause` y `play` de MediaSession:
el ⏸ del lock screen pausaba **nativamente** el elemento `<audio>` y, al
quedar en pausa, **iOS derriba la sesión de audio** ("Now Playing"). A
partir de ese momento el ▶ y el ⏭ del lock screen ya no pueden arrancar la
página — comportamiento confirmado empíricamente en el iPhone objetivo.
Pausar con el móvil bloqueado = sesión muerta = controles muertos.

### La estrategia

La v2 secuestra los botones de pausa/reproducción para que "pausar" **nunca**
pause de verdad:

1. **`silence.wav` en loop** (6 s de puro silencio PCM16 mono 8000 Hz,
   generado por `gen-tone.js`, 96 044 bytes). "Pausar" = cambiar el `src` al
   silencio: la sesión de audio sigue viva porque algo (inaudible) sigue
   SONANDO; iOS no tiene sesión que derribar. El elemento **nunca** se pausa.
2. **Handlers `pause`/`play` secuestrados**, registrados dentro de
   `registerHandlers()` para aprovechar el re-registro en cada `playing`
   (igual que ⏭/⏮, crítico en iOS). `pause` logea `pausehandler` y entra en
   silencio; `play` logea `playhandler` y vuelve a la pista anterior en la
   posición guardada (`savedTime`, restaurada en `loadedmetadata` con la
   metadata "Pista A/B — N Hz").
3. **Rescate en `visibilitychange`**: cubre "pauso en primer plano y LUEGO
   bloqueo" — si al pasar a oculto estamos en pausa falsa pero el elemento
   acabó pausado de verdad, se activa el silencio (`fakepause` con
   `via: 'rescue'`). **Contrapeso de batería**: si ese silencio solo fue
   rescate de primer plano, al volver a la página se pausa de verdad
   (reiniciar en primer plano es trivial); si vino del handler de pausa
   (pausado ya bloqueado), se deja sonando.
4. **Guarda en el detector de wrap**: el silencio loop-ea cada 6 s; ese wrap
   NO cuenta, NO cambia de pista y NO logea — solo refresca `lastTime`.

Todo el modo está gobernado por el toggle **"🤫 Modo pausa falsa"** de la
página (grande, **ON por defecto**, persistido en
`localStorage['locktest-fakepause']`): con **OFF** no se registran los
handlers ⏸/▶ (se retiran explícitamente) y la página se comporta como la v1
pura — el **grupo de control** del experimento. Cambiar el toggle re-registra
los handlers al vuelo.

### Protocolo de 6 pasos (numeración 0–6)

| Paso | Acción |
|---|---|
| **0** | **(Control)** Si ya hiciste el test v1, sáltate este paso: con el toggle **OFF**, reproduce, bloquea, pulsa ⏸, espera, pulsa ▶ → comprueba que **NO vuelve** (comportamiento nativo) |
| **1** | Toggle **ON**. Pulsa ▶ y bloquea el iPhone con el tono sonando |
| **2** | Bloqueado: pulsa ⏸ del widget → el título debería pasar a **"⏸ En pausa (silencio activo)"** (señal de que el handler corrió, no iOS) |
| **3** | Espera **30 s** (o más). Bloqueado: pulsa ▶ → ¿vuelve el tono? ¿sigue funcionando ⏭? |
| **4** | Desbloquea y mira **"reanudación real oculta"** y **"⏸ nativo mientras oculto"** |
| **5** | Repite también: pausa **EN primer plano**, bloquea, pulsa ▶ (valida el rescate del `visibilitychange`) |
| **6** | Anota resultados por separado en **pestaña Safari** y en la **app instalada** |

Señal visual sin desbloquear: si tras pulsar ⏸ el título del lock screen dice
"⏸ En pausa (silencio activo)", corrió el **handler de la página** (iOS no
cambia los metadatos por sí solo); si el título sigue mostrando la pista y el
sonido se corta, iOS pausó **nativamente**.

### Tabla de veredicto (pausa falsa)

| Señal observada | Veredicto | Qué significa |
|---|---|---|
| `resumeOkHidden > 0` — un `fakeplay` oculto fue seguido de un `playing` real del elemento | **PAUSA FALSA ✅** — el ▶ del lock screen reanuda tras pausar bloqueado | La estrategia funciona en este iOS: la sesión sobrevive al ⏸ gracias al silencio activo; una app puede "pausar" sin perder el control del lock screen |
| `nativePauseHidden > 0` y `fakePauseHidden === 0` — iOS pausó el elemento nativamente pese al handler | **PAUSA NATIVA ❌** — iOS no despacha el ⏸ al handler y derriba la sesión | La estrategia no funciona en este iOS; habría que buscar otra vía (p. ej. audio continuo real) |
| Ninguna de las dos señales | Sin datos de pausa aún | Bloquea, pulsa ⏸ del lock screen, espera 30 s, pulsa ▶ y mira si el tono vuelve |

### v2.1 — Rescate agresivo tras pausa nativa (la ventana de gracia)

Medida empírica en el iPhone objetivo: tras una pausa nativa con el móvil
bloqueado, **los controles siguen respondiendo "un pequeño tiempo" y luego
dejan de ir**. Es la firma exacta del modelo de WebKit: el proceso web se
mantiene vivo *mientras suena audio*; al pausar entra en su ciclo normal de
suspensión tras una **ventana de gracia** de segundos. La sesión de audio
muere en el instante de la pausa, pero el JS sigue corriendo durante esa
ventana — y es el único momento en que revivirla puede funcionar.

La v2.1 añade el rescate agresivo: en el mismo evento `pause` del elemento
mientras oculto (toggle ON), `silence.wav` + `play()` **inmediato**, con
reintentos acotados (8 intentos repartidos en ~60 s: 0,25 s → 30 s, eventos
`rescueattempt` con `n`). Es idempotente con el handler de pausa (si el
handler ya puso el silencio, solo reintenta el `play()`), se cancela al
primer `playing` y también al volver a primer plano.

| Nueva señal | Veredicto | Qué significa |
|---|---|---|
| `reviveOkHidden > 0` — el elemento arrancó oculto tras una pausa nativa | **REVIVIDA 🟡** — pregúntale a tus oídos: si el ▶ tras 30 s SONÓ, la estrategia completa funciona; si el elemento arrancó sin audio audible, iOS revive el estado pero no la sesión audible | Decisivo para la app: pausa bloqueada recuperable, o regla de diseño |

Contadores nuevos (persistidos igual en `locktest-counters`):
`fakePauseTotal/fakePauseHidden`, `fakePlayTotal/fakePlayHidden`,
`resumeOkHidden` (reanudación real oculta), `nativePauseHidden` (⏸ nativo
mientras oculto — la señal de muerte) y, desde la v2.1, `reviveOkHidden`
(revivido tras pausa nativa). Eventos nuevos en el log:
`fakepause`/`fakeplay` (con `via: handler | button | rescue`), `pausehandler`,
`playhandler` y `rescueattempt` (con `n`, los reintentos de la ventana de gracia).

> Nota de depuración (v2): para el smoke test en escritorio, el IIFE expone
> `window.__locktest = { enterFakePause, exitFakePlay, player, state }`
> — permite ejercitar la pausa falsa sin lock screen. (En la v3 el hook
> está extendido con `playTrack`, `next`, `prev` y `seek` — ver sección v3.)

## v3 — Reproductor de referencia

La v3 convierte el kit en un **reproductor completo y pulido** sin tocar NI
UNA LÍNEA de la semántica validada en el iPhone: el reproductor es ahora el
protagonista de la página y el kit de diagnóstico vive entero (protocolo,
contadores, veredictos, log y toggle) en un `<details>` colapsado al final.

### Qué añade

- **Modelo de pistas y cola**: `TRACKS = [{id, src, title, artist, album,
  art, hz, dur}×4]`; la cola es el array de índices (`state.queueIdx`) y
  `document.title` sigue la pista actual. Las cuatro pistas tienen
  duraciones DISTINTAS (20/20/24/16 s) a propósito: el código usa siempre
  `player.duration`, nunca una constante.
- **⏮/⏭ con semántica real**: prev reinicia la pista si lleva > 3 s y si no
  va a la anterior de la cola; next avanza con wrap al final (con shuffle:
  aleatoria distinta de la actual).
- **Shuffle y repeat** (off / todas / una, con estado visible en los
  botones): el avance automático por wrap los respeta — repeat-una NO
  avanza (el elemento ya loop-ea la misma pista; el wrap se sigue contando
  como diagnóstico), repeat-off al fin de cola entra en pausa falsa
  automáticamente (`fakepause via 'auto'`: fin de lista nativo sin matar la
  sesión).
- **Seek bar en la UI** (input range 0..duración) con tiempos
  transcurrido/restante, actualizada en `timeupdate`; mientras dura el drag
  (flag `dragging`) la barra no pelea con `timeupdate`, y al soltar aplica
  el seek (clamped).
- **`navigator.mediaSession.setPositionState({duration, playbackRate: 1,
  position})`** — la gran pieza que faltaba para parecer nativo: hace
  aparecer y mover el **scrubber del lock screen**. Se llama en cada
  `playing` y en `timeupdate` con throttle de ~1 Hz, siempre con position
  clamped a [0, duration] y try/catch (lanza si position > duration).
  Durante la pausa falsa se **congela**: al entrar en silencio se fija UNA
  vez `position = savedTime` con la duración de la PISTA pausada (no la del
  silencio) y no se vuelve a tocar (los wraps del silencio no actualizan);
  al salir, el primer `playing` refresca con la pista real.
- **Metadata por pista con artwork propio**: `icon-a/b/c/d.png` (naranja,
  verde, azul, rojo — círculo+waveform del mismo diseño), más `title`,
  `artist` y `album`. El título de pausa sigue siendo
  **"⏸ En pausa (silencio activo)"** (señal visual validada en la v2).
- **Pantalla now playing** oscura y nativa: artwork grande, título/artista/
  álbum, seek bar, tiempos, ⏮ ⏯ ⏭ grandes + shuffle/repeat pequeños, y la
  **cola visible** debajo (mini-art, título, duración; la actual
  resaltada; tap = reproducir esa). Safe-areas respetadas.
- **`seekto` del lock screen** con clamp — y durante la pausa falsa mueve la
  posición CONGELADA de la pista pausada (el silencio sigue sonando).
- **Diagnóstico colapsado** al final (`<details>`): protocolo, toggle
  "🤫 Modo pausa falsa" (ON por defecto, persistido), botones
  Reiniciar/Forzar wrap, panel de contadores, los dos veredictos y el log
  en bruto — todo accesible, nada eliminado.
- **Hook de depuración extendido**:
  `window.__locktest = { playTrack, next, prev, seek, enterFakePause,
  exitFakePlay, player, state }` — `state` es a la vez función (snapshot)
  y objeto vivo (`state.queueIdx`, `state.current`, …);
  `playTrack` acepta posición de cola (número) o id de pista (`'c'`).

### Qué NO toca (la receta validada, intacta)

1. **`player.loop = true` SIEMPRE** — `ended` nunca debe disparar; iOS
   cierra la sesión de audio si un elemento termina naturalmente en
   background. Se reafirma en cada swap de src.
2. **Avance de pista SOLO por detección de wrap en `timeupdate`**
   (`lastTime > dur*0.8 && cur < dur*0.2`), relativo a `player.duration`.
3. **Handlers de MediaSession re-registrados en CADA `playing`** — iOS
   ignora registros previos a "Now Playing".
4. **`setActionHandler('seekbackward'/'seekforward', null)` explícitos** —
   si no, iOS muestra ±10 s en vez de ⏮⏭.
5. **`navigator.audioSession.type = 'playback'`** con feature-detect.
6. **Pausa falsa**: `pause` → swap a `silence.wav` en loop (el elemento
   NUNCA se pausa en background); `play` → vuelta a la pista en `savedTime`
   (restaurado en `loadedmetadata`).
7. **Rescate v2.1**: en el `pause` del ELEMENTO con
   `document.visibilityState === 'hidden'` y toggle ON → `tryRescue()`
   inmediato: silencio + `play()` con 8 reintentos (0,25 s → 30 s, eventos
   `rescueattempt`), idempotente, cancelado al primer `playing` o al volver
   a visible.
8. **Contrapeso de batería**: visible + userPaused + silencio +
   silenceViaRescue → pausa real en primer plano.
9. **Guard del wrap durante el silencio**: el loop del silencio no cuenta,
   no avanza, no logea.
10. **Contadores persistidos en localStorage + log en bruto** — mismos
    eventos, mismas claves (`locktest-log`, `locktest-counters`,
    `locktest-fakepause`), mismos veredictos.

### Protocolo de verificación en iPhone (v3)

El protocolo v2.1 (pasos 0–6, pestaña y app instalada) se repite TAL CUAL;
la v3 añade una comprobación nueva:

| Paso | Acción | Señal esperada |
|---|---|---|
| 1–6 | Protocolo v2.1 completo (toggle ON/OFF, ⏸/▶/⏭ del lock screen, pausa en primer plano → bloqueo → ▶) | Idéntico a v2.1: título "⏸ En pausa (silencio activo)", tono que vuelve tras 30 s, ⏭ funcional, contadores vivos |
| **7 (nuevo)** | Con el móvil bloqueado y el tono sonando, **arrastra el scrubber del widget** (ahora debería existir gracias a `setPositionState`) | La posición de la pista se mueve al soltar (llega como `seekto` con `seekTime` y se aplica clamped). **Es la única pieza nueva sin validar en iPhone** |
| 8 (extra) | ⏮ con la pista a mitad → reinicia; ⏮ al empezar → pista anterior; artwork de color por pista en el lock screen | Semántica real de prev; el artwork cambia de color (naranja/verde/azul/rojo) con cada pista |

Si el scrubber NO aparece o NO mueve la posición, el resto de la receta
sigue siendo válida: solo `setPositionState` quedaría por revisar (p. ej.
cadencia del throttle o duración no finita en el primer instante).

## v4 — Modo Twitch: por qué funciona y cómo lo imita el kit

### ¿Por qué twitch.tv funciona?

Porque **no usa `<audio>` + fichero**: Twitch reproduce con un elemento
**`<video>` + HLS**, que viaja por la ruta nativa de **AVPlayer**. Con esa
ruta, pausar y reanudar desde el lock screen es comportamiento del SISTEMA,
no de la página — el widget hace pausa/▶/scrubber nativos y punto.

La historia la documenta el propio WebKit: el bug
[198277 — "Audio stops playing when standalone web app is no longer in foreground"](https://bugs.webkit.org/show_bug.cgi?id=198277)
(2019–2022, el histórico "audio en PWAs muere en background") se cerró como
duplicado de
[232909 — "[iOS] Adopt -[AVAudioSession setAuditTokensForProcessAssertion:]"](https://bugs.webkit.org/show_bug.cgi?id=232909)
(fix en [r273069/r285584](https://commits.webkit.org/r285584), **incluido en
iOS 15.4**). Un usuario lo confirmó en el propio bug: *"I can even pause/stop
and then resume the playback from the lockscreen controls when the web app is
in the background"*. Es decir: **la pausa nativa + ▶ desde el lock screen en
PWAs instaladas FUNCIONA desde 15.4** — y el usuario del iPhone objetivo
reporta fallo exactamente en eso. Así que o su iOS lo ha regresado, o
NUESTRO código interfiere (sospechosos: `navigator.audioSession.type` al
cargar, o combinaciones de handlers). La v4 cambia de ruta: **elemento
`<video playsinline>`** y un modo que replica la receta de Twitch.

### La receta twitch del kit (modo default 📺)

- **`<video playsinline loop>`** — los WAV solo-audio se reproducen
  perfectamente en `<video>` (no hay pista de vídeo, y `playsinline` evita
  el fullscreen/inline de iOS). Mismos eventos y propiedades que `<audio>`.
- **MediaSession SOLO metadata**: título/artista/álbum/artwork por pista
  (como el lock screen de Twitch muestra el título y la carátula del
  directo). NADA MÁS.
- **CERO `setActionHandler`** — ni nexttrack/previoustrack/seekto, ni los
  null de seek±. Una carga fresca en twitch **jamás** toca handlers.
- **CERO `navigator.audioSession.type`** (el assignment del arranque queda
  gated: solo en modos ≠ twitch).
- **CERO `setPositionState`** — para un elemento VIDEO, iOS muestra el
  scrubber nativo por su cuenta.
- **La detección de wrap sigue viva** (`timeupdate`, page-side): el avance
  automático de cola funciona igual — e invisible para iOS.
- Pausa/reanudación/scrubber/⏭⏮ **100% nativos**. El objetivo: que el lock
  screen se comporte exactamente como el de Twitch — pausas, esperas, le das
  al play y vuelve.

### Protocolo (lo que el usuario pregunta)

| Paso | Acción | Qué mirar |
|---|---|---|
| **1 · EL TEST** | Modo 📺 **TWITCH** en una **pestaña de Safari** (como se abre Twitch): ▶ → bloquea → ⏸ del widget → espera **60 s** → ▶ → ¿vuelve el tono? → scrubber nativo (⏭/⏮ no aparecen: vídeo puro) | Es la experiencia Twitch, o no lo es |
| **2** | Mismo modo TWITCH en la **PWA instalada** | ¿se mantiene? |
| **3** | Activa **Fuente: 💾 blob** y repite twitch (pestaña y PWA) | El modo offline simulado debe comportarse igual que la red |
| **4 · solo si 1–3 fallan** | La **escalera de respaldo**: ⏸ Nativa → 🔇 Muda → 🤫 Silencio (2º plano + bloqueo) | Compara qué rompe y qué aguanta |

> Si DESLIZAS la app para cerrarla en el app switcher, TODO muere (igual que
> las apps nativas) — no es un fallo.

### La escalera de respaldo (aislamiento)

| Modo | ⏸ hace | ▶ hace | Papel |
|---|---|---|---|
| **📺 Twitch** (default) | nada nuestro: 100% nativo (metadata only) | nativo | la ruta de twitch.tv, a validar |
| **⏸ Nativa** | nada: iOS pausa el elemento de verdad | `play()` (iOS puede bloquearlo) | v1 + instrumentación v3 (metadata, ⏭⏮/seekto, scrubber): aísla qué parte de NUESTRO código interfiere |
| **🔇 Muda** | `muted=true`, el elemento NUNCA se detiene | seek a `savedTime` + unmute (sin `play()`) | hipótesis v4: la sesión no puede morir si algo sigue reproduciendo (mudo) |
| **🤫 Silencio** | swap a `silence.wav` en loop + rescate v2.1 | vuelta a la pista en `savedTime` | maquinaria v2–v3 intacta — el usuario reporta que falla en 2º plano+bloqueado |

Tabla de decisión:

| Resultado | Lectura | Camino |
|---|---|---|
| Twitch funciona en pestaña (y PWA) | Nuestro código anterior estaba interfiriendo — la solución era BORRAR, no añadir | quedarnos 100% nativos estilo Twitch |
| Twitch funciona en pestaña pero falla en PWA | tu iOS regresionó para PWAs (el bug 198277 reabierto) | decidir: pestaña-nativa o PWA + muda/silencio |
| Twitch falla en ambos | regresión total de la ruta nativa | la **muda** es el camino |

### Siguiente escalón si hace falta: HLS

Si el modo twitch con WAV no reproduce el comportamiento, el siguiente
ingrediente es **HLS (m3u8)** — exactamente lo que Twitch sirve y la forma
en que AVPlayer consume el directo. El backend real de la app lo servirá
igualmente; el kit lo deja anotado como siguiente paso, no como pieza de
esta versión.

### Fuente: 🔗 red / 💾 blob (offline simulado)

Tercer eje del kit: un selector persistido en
`localStorage['locktest-source']` (`'red' | 'blob'`, default `'red'`).

- En modo **blob**, al arrancar el kit precarga los 5 WAV (tonos + silencio)
  con `fetch()` → `Response.blob()` → un objectURL por fichero, y guarda el
  mapa `{'tone-a.wav': 'blob:…', …}`.
- **TODA asignación de `player.src` pasa por una única función `setSrc`**
  (usada por el wrap, ⏭/⏮, la pausa falsa y el rescate): en modo blob
  asigna el objectURL; si el mapa aún no está listo, cae a la URL de red y
  lo logea (`blobmiss`). Cambiar red→blob al vuelo reconstruye el mapa y
  re-asigna el src actual **con seek a la posición actual** (evento
  `sourcemode`).
- **Propósito**: simula EXACTAMENTE el modo offline de la app real (pistas
  en Cache API → blob URLs). Las dos incógnitas que valida en iPhone:
  (1) pausa nativa + ▶ con blob como fuente en modo twitch, (2) swaps de
  blob con el móvil bloqueado. El panel muestra la fila "fuente actual"
  (red/blob + nº de blobs cacheados).

### Telemetría de sesión (todos los modos) — el microscopio

La [Audio Session API](https://developer.mozilla.org/docs/Web/API/Audio_Session_API)
(`navigator.audioSession`, Safari 17+) formaliza el modelo que el kit medía
a ciegas: la sesión está **`active`** SOLO mientras algo produce audio y
pasa a **`inactive`** cuando TODO se detiene. El kit la instrumenta en
todos los modos (el listener **solo observa**, no toca la sesión):

- Al arrancar: `sessionstate init→<estado>` en el log.
- Cada `statechange`: `sessionstate <anterior>→<nuevo>`.
- **`active`** — algo suena: sesión viva. **`inactive`** — sesión muerta:
  cada transición a `inactive` con la página oculta incrementa
  **`sessionDeadHidden`** ("sesión inactiva mientras oculto") — la firma de
  la muerte en el escenario que falla. **`interrupted`** — una llamada,
  Siri u otra app se llevó el audio.
- Feature-detect: donde no exista la API (p. ej. Chromium) la fila del
  panel muestra **`n/d`** y no hay log de sesión — sin error alguno.

### Veredicto del modo muda (tercer bloque, independiente)

| Señal | Veredicto | Qué significa |
|---|---|---|
| `muteResumeHidden > 0` | **PAUSA MUDA 🟡** | ⏸ y ▶ llegaron a tus handlers con la app oculta y el elemento NUNCA se detuvo (no hubo `play()` que iOS pudiera bloquear). ¿Reanudó POR EL SEGUNDO EXACTO y sonó? Sí ⇒ ✅ estrategia completa; No ⇒ mira "sesión inactiva mientras oculto": si > 0, la sesión murió de todos modos |
| `nativePauseHidden > 0` y `mutePauseHidden === 0` | **MUDA NATIVA ❌** | iOS pausó el elemento nativamente antes de que la muda engaged: el handler no intercepta el ⏸ |
| Ninguna | Sin datos | Prueba el protocolo con el modo MUDA activo |

Contadores nuevos (persistidos igual en `locktest-counters`):
`mutePauseTotal/mutePauseHidden`, `muteResumeTotal/muteResumeHidden` y
`sessionDeadHidden`. Eventos nuevos en el log: `mutepause`/`muteresume`
(con `via: handler | button`), `pbstate` (una vez: soporte de
`mediaSession.playbackState`), `sessionstate` (inicial + transiciones),
`sourcemode` (cambio de fuente) y `blobready`/`blobmiss`/`blobfail` (ciclo
de vida de los objectURLs).

Selector de modo persistido en `localStorage['locktest-pausemode']`
(`'twitch' | 'nativa' | 'muda' | 'silencio'`, default `'twitch'`). La clave
v3 `locktest-fakepause` migra sola: `'on'` ⇒ silencio, `'off'` ⇒ nativa.
Cambiar de modo al vuelo re-registra los handlers y limpia el estado del
modo anterior (silencio→otro restaura la pista; muda→otro desmutea y
vuelve al punto exacto).

El hook de depuración crece: `window.__locktest` añade `enterMutePause`,
`exitMuteResume`, `audioSession()` (estado de la sesión o `'n/d'`),
`pauseMode()`, `sourceMode()` y `element()` (`'VIDEO'`).

## v5 — Modo Player: la receta final (twitch + botones de salto)

Requisito cerrado tras el test v4 en el iPhone: **es necesario poder pasar
de pista desde la pantalla bloqueada** — y en la web de iOS el ÚNICO
mecanismo para que el lock screen muestre ⏭/⏮ es registrar los handlers
`nexttrack`/`previoustrack` (twitch.tv tampoco los tiene: su directo no
tiene cola; con cero handlers, iOS no dibuja los botones).

`player` es exactamente eso: la receta twitch del v4 **más** los handlers
de salto y scrubber:

| Pieza | 🎵 Player |
|---|---|
| Elemento | `<video playsinline>` (ruta nativa de AVPlayer) |
| ⏸/▶ | **100% nativos** (sin handler de pause/play) |
| ⏭/⏮ lock screen | handlers `nexttrack`/`previoustrack` |
| Scrubber | handler `seekto` (±10 s a null, como siempre) |
| `navigator.audioSession.type` | **NUNCA** (sospechoso de interferir la pausa nativa) |
| `setPositionState` | **NUNCA** (en un VIDEO el scrubber es nativo; otro sospechoso) |

Es el default (`'player'`) y migra a quien viniera de `'twitch'` — además
queda `'twitch'` como control puro, `'nativa'` con los DOS sospechosos
incluidos (aisla si la pausa se rompe por `audioSession.type`/
`setPositionState` y no por los handlers), y muda/silencio de último
recurso.

**La única incógnita que queda por validar en iPhone**: con los handlers
de salto registrados, ¿la pausa nativa de twitch sigue funcionando
(⏸ → 60 s → ▶ → reanuda en el segundo exacto)? Si player falla la pausa
y twitch la tenía, los handlers son el culpable y `'nativa'` separa los
otros dos sospechosos. Si player pasa todo → **reproductor cerrado**:
video + metadata + handlers de salto, cero maquinaria de emergencia.

## v6 — Audio vs video: el layout del lock screen sigue al ELEMENTO

El test v5 en el iPhone dio el dato que cierra el diagnóstico: con el
elemento `<video>` y los handlers `nexttrack`/`previoustrack`
registrados, el lock screen mostró **botones de ±10 s** (controles de
VÍDEO) en vez de ⏮⏭. Y en las v1–v3 (elemento `<audio>`) los ⏭⏮ SÍ
salían y funcionaban con los mismos handlers.

Conclusión: **iOS dibuja los botones del lock screen según el tipo de
elemento**, no según los handlers: `<audio>` ⇒ controles de música;
`<video>` ⇒ controles de vídeo (±10 s, como cualquier película — y como
twitch.tv, que es un directo y por eso tampoco tiene salto).

La consecuencia: para una app de MÚSICA el elemento debe ser `<audio>`.
Y queda exactamente UNA celda de la matriz sin probar en el iPhone:

| Elemento | Handlers salto | audioSession/positionState | Botones | Pausa nativa |
|---|---|---|---|---|
| `<audio>` (v1–v3) | ✓ | **sí (interferían)** | ⏮⏭ ✓ | ✗ murió |
| `<video>` (v4–v5) | ✓ | no | ±10 s ✗ | ¿? |
| **`<audio>` (v6, default)** | ✓ | **NUNCA** | ⏮⏭ (esperado) | **¿? ← el test** |

El toggle **Elemento: 🔊 audio / 📺 video** (persistido en
`locktest-element`, default audio) permite comparar ambos en el mismo
día. El swap se aplica al arrancar (recarga la página al cambiar).

**Si la celda v6 da ⏮⏭ + pausa nativa → RECEPTOR CERRADO**: `<audio>` +
metadata + handlers de salto + nada más — y el villano de toda la saga
habría sido `navigator.audioSession.type`/`setPositionState`, no el
audio. **Si la pausa muere en audio puro** → el trade-off es fundamental:
audio da los botones pero iOS mata la sesión al pausar; video da pausa
nativa pero botones de vídeo → la solución es audio + pausa muda
(maquinaria JS, modo 🔇).

## Ficheros del kit

| Fichero | Descripción |
|---|---|
| `index.html` | Todo el kit: reproductor v4 (elemento `<video playsinline>`, 4 modos de pausa, fuente red/blob) + UI en español + JS inline (sin dependencias) |
| `manifest.webmanifest` | PWA: standalone, iconos 192/512 |
| `icon-192.png`, `icon-512.png` | Icono de la app — generados por `icons.js` (PNG válido desde cero) |
| `icon-a.png` … `icon-d.png` | Artwork por pista (v3): círculo+waveform en naranja #FF7A1A, verde #30D358, azul #0A84FF y rojo #FF453A, 192×192 — generados por `icons.js` |
| `tone-a.wav`, `tone-b.wav` | Generados por `gen-tone.js` (senoide 440/660 Hz, 20 s) |
| `tone-c.wav`, `tone-d.wav` | Generados por `gen-tone.js` (v3: senoide 392 Hz 24 s ≈ 384 044 B; 294 Hz 16 s ≈ 256 044 B — duraciones distintas a propósito) |
| `silence.wav` | Generado por `gen-tone.js` (6 s de silencio PCM16 mono 8000 Hz, 96 044 bytes) — base del modo "pausa falsa" v2 |
| `gen-tone.js`, `icons.js` | Scripts Node de regeneración de assets (no se sirven) |
| `README.md` | Este documento |

Para regenerar los assets: `node gen-tone.js && node icons.js`.

## Notas técnicas

- Los WAV son PCM 16-bit mono 8000 Hz. Duraciones propias por pista (v3):
  20 s = 320 044 B (tone-a/tone-b), 24 s = 384 044 B (tone-c),
  16 s = 256 044 B (tone-d); 44 bytes de cabecera + 16 000 B/s de datos.
  Fade-in/out de 50 ms en todas para evitar clics — el fade además marca el
  wrap de forma audible. `silence.wav`: 6 s, 96 044 B.
- El log en bruto (últimos 40 eventos) se puede desplegar en la sección
  colapsable de la página; el persistido en localStorage llega a 500.
- Eventos registrados: `wrap` (con pista), `srcswap`, `nexttrack`,
  `previoustrack`, `seekto`, `play`, `pause`, `ended`,
  `visibilitychange` (como `hidden`/`visible`), y desde v2/v2.1:
  `pausehandler`, `playhandler`, `fakepause`/`fakeplay` (con `via`:
  handler | button | rescue | auto) y `rescueattempt` (con `n`). Desde la
  v4: `mutepause`/`muteresume` (con `via`), `pbstate` (una vez),
  `sessionstate` (con `from→to`), `sourcemode` (con `from→to`) y
  `blobready`/`blobmiss`/`blobfail` (con `url`).
- **v4 · elemento**: el reproductor usa `<video id="player" playsinline
  webkit-playsinline loop preload="auto">` — mismos eventos/propiedades
  que el `<audio>` de las secciones v1–v3 (que describen el histórico).
- `ended` no debería dispararse nunca (loop activo); si aparece en el log es
  señal de que algo rompió la sesión de audio.
