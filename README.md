# 🔒 LockTest — ¿Sigue vivo tu JavaScript con el iPhone bloqueado?

Kit de diagnóstico **autocontenido** (un HTML + tres WAV + dos PNG generados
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

## Qué mide exactamente

La pista dura **20 s** y tiene `loop=true`. Cuando el loop "salta" de ~20 s a
0:00 se detecta un **wrap** (en `timeupdate`:
`lastTime > duración*0.8 && currentTime < duración*0.2`). En ese momento el
kit emula "siguiente pista": alterna entre `tone-a.wav` (440 Hz) y
`tone-b.wav` (660 Hz) y sigue sonando. Dos tonos distintos → el cambio de
pista se distingue **de oído**.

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

### Controles de la página

| Botón | Qué hace |
|---|---|
| **▶ Reproducir** | Gesto de usuario: `player.play()` + `registerHandlers()` |
| **⏸ Pausar** | `player.pause()` |
| **Forzar wrap en 2 s (debug)** | `player.currentTime = duración-2` — para verificar la lógica de wrap en escritorio en segundos, sin esperar 20 s |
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

> Nota de depuración: para el smoke test en escritorio, el IIFE expone
> `window.__locktest = { enterFakePause, exitFakePlay, player, state }`
> — permite ejercitar la pausa falsa sin lock screen.

## Ficheros del kit

| Fichero | Descripción |
|---|---|
| `index.html` | Todo el kit: UI en español + JS inline (sin dependencias) |
| `manifest.webmanifest` | PWA: standalone, iconos 192/512 |
| `icon-192.png`, `icon-512.png` | Generados por `icons.js` (PNG válido desde cero) |
| `tone-a.wav`, `tone-b.wav` | Generados por `gen-tone.js` (senoide 440/660 Hz, 20 s) |
| `silence.wav` | Generado por `gen-tone.js` (6 s de silencio PCM16 mono 8000 Hz, 96 044 bytes) — base del modo "pausa falsa" v2 |
| `gen-tone.js`, `icons.js` | Scripts Node de regeneración de assets (no se sirven) |
| `README.md` | Este documento |

Para regenerar los assets: `node gen-tone.js && node icons.js`.

## Notas técnicas

- Los WAV son PCM 16-bit mono 8000 Hz, 20 s (320 044 bytes cada uno:
  44 de cabecera + 320 000 de datos), con fade-in/out de 50 ms para evitar
  clics. El fade además marca el wrap de forma audible cada 20 s.
- El log en bruto (últimos 40 eventos) se puede desplegar en la sección
  colapsable de la página; el persistido en localStorage llega a 500.
- Eventos registrados: `wrap` (con pista), `srcswap`, `nexttrack`,
  `previoustrack`, `seekto`, `play`, `pause`, `ended`,
  `visibilitychange` (como `hidden`/`visible`).
- `ended` no debería dispararse nunca (loop activo); si aparece en el log es
  señal de que algo rompió la sesión de audio.
