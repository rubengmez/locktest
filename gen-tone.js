#!/usr/bin/env node
/**
 * gen-tone.js — Genera los tonos de prueba del kit LockTest.
 *
 *   tone-a.wav : senoide 440 Hz  (Pista A)
 *   tone-b.wav : senoide 660 Hz  (Pista B)
 *   silence.wav: 6 s de silencio puro, muestras a cero (v2 · pausa falsa)
 *
 * WAV PCM 16-bit mono 8000 Hz, 20 s de duración, fade-in/fade-out de 50 ms
 * para evitar clics. Cabecera RIFF/WAVE estándar de 44 bytes. Sin dependencias.
 * silence.wav usa exactamente la misma cabecera, solo que con 6 s de datos
 * a cero (44 + 6*8000*2 = 96 044 bytes).
 *
 * Uso: node gen-tone.js   (deja los .wav junto a este script)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 8000;                       // Hz
const DURATION = 20;                            // segundos
const NUM_SAMPLES = SAMPLE_RATE * DURATION;      // 160 000 muestras
const FADE = Math.round(0.05 * SAMPLE_RATE);    // 50 ms = 400 muestras
const AMPLITUDE = 0.8 * 32767;                   // pico al 80 % para no saturar
const SIL_DURATION = 6;                          // segundos de silencio (v2)

/** Cabecera WAV estándar de 44 bytes (RIFF/WAVE + fmt PCM16 + data). */
function wavHeader(dataBytes) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');                // 0..3   magia
  h.writeUInt32LE(36 + dataBytes, 4);        // 4..7   tamaño del RIFF - 8
  h.write('WAVE', 8, 'ascii');               // 8..11
  h.write('fmt ', 12, 'ascii');              // 12..15 subchunk "fmt "
  h.writeUInt32LE(16, 16);                   // 16..19 tamaño del fmt (PCM = 16)
  h.writeUInt16LE(1, 20);                    // 20..21 formato: 1 = PCM sin compresión
  h.writeUInt16LE(1, 22);                    // 22..23 canales: mono
  h.writeUInt32LE(SAMPLE_RATE, 24);          // 24..27 sample rate
  h.writeUInt32LE(SAMPLE_RATE * 1 * 2, 28);  // 28..31 byte rate = 16 000
  h.writeUInt16LE(2, 32);                    // 32..33 block align (2 bytes/muestra)
  h.writeUInt16LE(16, 34);                   // 34..35 bits por muestra
  h.write('data', 36, 'ascii');              // 36..39 subchunk "data"
  h.writeUInt32LE(dataBytes, 40);            // 40..43 bytes de datos PCM
  return h;
}

/** Muestras PCM16 de una senoide con envolvente de 50 ms a cada lado. */
function sineTone(freq) {
  const data = Buffer.alloc(NUM_SAMPLES * 2);
  for (let i = 0; i < NUM_SAMPLES; i++) {
    let env = 1;
    if (i < FADE) {
      env = i / (FADE - 1);                                        // fade-in
    } else if (i >= NUM_SAMPLES - FADE) {
      env = (NUM_SAMPLES - 1 - i) / (FADE - 1);                    // fade-out
    }
    const v = Math.round(AMPLITUDE * env * Math.sin(2 * Math.PI * freq * (i / SAMPLE_RATE)));
    data.writeInt16LE(v, i * 2);
  }
  return data;
}

function writeTone(freq, file) {
  const data = sineTone(freq);
  const wav = Buffer.concat([wavHeader(data.length), data]);
  fs.writeFileSync(path.join(__dirname, file), wav);
  console.log(file + ': ' + wav.length + ' bytes — ' + freq + ' Hz, ' + DURATION +
    ' s, PCM16 mono ' + SAMPLE_RATE + ' Hz, fade 50 ms');
}

writeTone(440, 'tone-a.wav');
writeTone(660, 'tone-b.wav');

/** silence.wav: 6 s de PCM16 mono 8000 Hz con TODAS las muestras a cero.
 *  Buffer.alloc inicializa a 0: no hay nada que samplear. Misma estructura
 *  de cabecera que los tonos (44 bytes). Base del modo "pausa falsa" (v2). */
function writeSilence(file) {
  const data = Buffer.alloc(SIL_DURATION * SAMPLE_RATE * 2); // ceros
  const wav = Buffer.concat([wavHeader(data.length), data]);
  fs.writeFileSync(path.join(__dirname, file), wav);
  console.log(file + ': ' + wav.length + ' bytes — silencio, ' + SIL_DURATION +
    ' s, PCM16 mono ' + SAMPLE_RATE + ' Hz, muestras a cero');
}

writeSilence('silence.wav');
