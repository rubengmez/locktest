# 🔒 LockTest — ¿Sigue vivo tu JavaScript con el iPhone bloqueado?

Kit de diagnóstico **autocontenido** (un HTML + dos WAV + dos PNG generados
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

## Ficheros del kit

| Fichero | Descripción |
|---|---|
| `index.html` | Todo el kit: UI en español + JS inline (sin dependencias) |
| `manifest.webmanifest` | PWA: standalone, iconos 192/512 |
| `icon-192.png`, `icon-512.png` | Generados por `icons.js` (PNG válido desde cero) |
| `tone-a.wav`, `tone-b.wav` | Generados por `gen-tone.js` (senoide 440/660 Hz, 20 s) |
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
