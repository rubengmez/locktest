#!/usr/bin/env node
/**
 * gen-tone.js — Genera los tonos de prueba del kit LockTest.
 *
 *   tone-a.wav : senoide 440 Hz, 20 s  (Pista A)
 *   tone-b.wav : senoide 660 Hz, 20 s  (Pista B)
 *   tone-c.wav : senoide 392 Hz, 24 s  (Pista C · v3)
 *   tone-d.wav : senoide 294 Hz, 16 s  (Pista D · v3)
 *   silence.wav: 6 s de silencio puro, muestras a cero (v2 · pausa falsa)
 *
 * WAV PCM 16-bit mono 8000 Hz, fade-in/fade-out de 50 ms para evitar clics.
 * Cabecera RIFF/WAVE estándar de 44 bytes. Sin dependencias.
 *
 * v3: las pistas tienen duraciones DISTINTAS a propósito (20/20/24/16 s) —
 * el reproductor real suena pistas de duraciones distintas y el código NO
 * puede asumir 20 s (el detector de wrap usa player.duration, nunca una
 * constante). tone-a/tone-b se regeneran byte a byte idénticos.
 * silence.wav usa exactamente la misma cabecera, solo que con 6 s de datos
 * a cero (44 + 6*8000*2 = 96 044 bytes).
 *
 * Uso: node gen-tone.js   (deja los .wav junto a este script)
 */
'use strict';

const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 8000;                       // Hz
const FADE = Math.round(0.05 * SAMPLE_RATE);    // 50 ms = 400 muestras
const AMPLITUDE = 0.8 * 32767;                 // pico al 80 % para no saturar
const SIL_DURATION = 6;                         // segundos de silencio (v2)

// v3: cada tono declara su PROPIA duración (nada asume 20 s).
const TONES = [
  { freq: 440, file: 'tone-a.wav', duration: 20 },
  { freq: 660, file: 'tone-b.wav', duration: 20 },
  { freq: 392, file: 'tone-c.wav', duration: 24 },
  { freq: 294, file: 'tone-d.wav', duration: 16 }
];

/** Cabecera WAV estándar de 44 bytes (RIFF/WAVE + fmt PCM16 + data). */
function wavHeader(dataBytes) {
  const h = Buffer.alloc(44);
  h.write('RIFF', 0, 'ascii');                // 0..3   magia
  h.writeUInt32LE(36 + dataBytes, 4);         // 4..7   tamaño del RIFF - 8
  h.write('WAVE', 8, 'ascii');                // 8..11
  h.write('fmt ', 12, 'ascii');               // 12..15 subchunk "fmt "
  h.writeUInt32LE(16, 16);                    // 16..19 tamaño del fmt (PCM = 16)
  h.writeUInt16LE(1, 20);                     // 20..21 formato: 1 = PCM sin compresión
  h.writeUInt16LE(1, 22);                     // 22..23 canales: mono
  h.writeUInt32LE(SAMPLE_RATE, 24);          // 24..27 sample rate
  h.writeUInt32LE(SAMPLE_RATE * 1 * 2, 28);   // 28..31 byte rate = 16 000
  h.writeUInt16LE(2, 32);                     // 32..33 block align (2 bytes/muestra)
  h.writeUInt16LE(16, 34);                    // 34..35 bits por muestra
  h.write('data', 36, 'ascii');              // 36..39 subchunk "data"
  h.writeUInt32LE(dataBytes, 40);             // 40..43 bytes de datos PCM
  return h;
}

/** Muestras PCM16 de una senoide con envolvente de 50 ms a cada lado. */
function sineTone(freq, duration) {
  const numSamples = SAMPLE_RATE * duration;
  const data = Buffer.alloc(numSamples * 2);
  for (let i = 0; i < numSamples; i++) {
    let env = 1;
    if (i < FADE) {
      env = i / (FADE - 1);                                        // fade-in
    } else if (i >= numSamples - FADE) {
      env = (numSamples - 1 - i) / (FADE - 1);                     // fade-out
    }
    const v = Math.round(AMPLITUDE * env * Math.sin(2 * Math.PI * freq * (i / SAMPLE_RATE)));
    data.writeInt16LE(v, i * 2);
  }
  return data;
}

function writeTone(freq, file, duration) {
  const data = sineTone(freq, duration);
  const wav = Buffer.concat([wavHeader(data.length), data]);
  fs.writeFileSync(path.join(__dirname, file), wav);
  console.log(file + ': ' + wav.length + ' bytes — ' + freq + ' Hz, ' + duration +
    ' s, PCM16 mono ' + SAMPLE_RATE + ' Hz, fade 50 ms');
}

for (const t of TONES) writeTone(t.freq, t.file, t.duration);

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
