# -*- coding: utf-8 -*-
"""Genera las bandas sonoras procedurales de las cinemáticas (WAV 48 kHz estéreo)."""
import math
import os
import struct
import wave

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT = os.path.dirname(HERE)
OUT = os.path.join(PROJECT, "blender_frames")
SR = 48000


def write_wav(path, stereo):
    stereo = np.clip(stereo, -0.98, 0.98)
    data = (stereo * 32767.0).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())


def env(t, a=0.01, r=0.01, dur=None):
    """Ataque/decay lineales simples."""
    e = np.clip(t / max(a, 1e-4), 0, 1)
    if dur is not None:
        e = e * np.clip((dur - t) / max(r, 1e-4), 0, 1)
    return e


def note(freq, t, amp=0.2, attack=0.05, decay=1.5, harmonics=(1.0, 0.35, 0.15), detune=0.0):
    tt = np.maximum(t, 0)
    e = np.clip(tt / attack, 0, 1) * np.exp(-tt / decay)
    s = np.zeros_like(t)
    for i, h in enumerate(harmonics):
        f = freq * (i + 1) * (1.0 + detune * (i - 1) * 0.002)
        s += h * np.sin(2 * np.pi * f * t + i * 0.7)
    return s * e * amp


def pad(freqs, t, dur, amp=0.12, attack=0.8, release=0.9, bright=1.0):
    tt = np.clip(t, 0, dur)
    e = np.clip(tt / attack, 0, 1) * np.clip((dur - tt) / release, 0, 1)
    s = np.zeros_like(t)
    for k, f in enumerate(freqs):
        for d in (-0.004, 0.0, 0.004):
            s += np.sin(2 * np.pi * f * (1 + d) * t + k) * 0.33
            s += bright * 0.12 * np.sin(2 * np.pi * f * 2 * (1 + d) * t + k * 1.3)
            s += 0.06 * np.sin(2 * np.pi * f * 3 * (1 + d) * t + k * 0.5)
    return s * e * amp


def smooth_noise(t, seed=0, cutoff=0.01):
    rng = np.random.default_rng(seed)
    raw = rng.normal(0, 1, len(t))
    # filtro de media móvil
    k = max(1, int(1.0 / cutoff))
    kern = np.hanning(k)
    kern /= kern.sum()
    return np.convolve(raw, kern, mode="same")


def lowpass(x, alpha=0.02):
    y = np.zeros_like(x)
    acc = 0.0
    for i in range(len(x)):
        acc += alpha * (x[i] - acc)
        y[i] = acc
    return y


def make_intro(duration=10.75):
    n = int(SR * duration)
    t = np.arange(n) / SR
    L = np.zeros(n)
    R = np.zeros(n)

    # Pad de acordes (Dm - Bb - F - C)
    chords = [
        (0.0, 3.6, [73.42, 146.83, 220.0, 293.66, 349.23]),   # Dm
        (2.6, 3.2, [58.27, 116.54, 174.61, 233.08, 293.66]),  # Bb
        (5.0, 3.0, [87.31, 174.61, 261.63, 329.63, 349.23]),  # F
        (7.2, 3.4, [65.41, 130.81, 196.0, 261.63, 329.63]),   # C
    ]
    for st, du, fr in chords:
        tt = t - st
        p = pad(fr, tt, du, amp=0.11, attack=1.2, release=1.2)
        pan = 0.15
        L += p * (1 - pan)
        R += p * (1 + pan)

    # Pad cálido brillante al final (título)
    tt = t - 7.0
    fin = pad([146.83, 220.0, 293.66, 440.0, 587.33], tt, 3.6, amp=0.10, attack=0.8, release=1.0)
    L += fin * 0.9
    R += fin * 1.05

    # Bajo
    for st, du, f in [(0.0, 3.2, 36.71), (2.6, 2.9, 29.14), (5.0, 2.7, 43.65), (7.2, 3.2, 32.7)]:
        tt = t - st
        b = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * f * 2 * tt)
        e = np.clip(tt / 0.4, 0, 1) * np.exp(-np.maximum(tt, 0) / (du * 0.8)) * (tt > 0)
        L += b * e * 0.13
        R += b * e * 0.13

    # Aire / viento
    wind = lowpass(smooth_noise(t, 3, 0.004), 0.006)
    wind = wind / (np.abs(wind).max() + 1e-6)
    mod = 0.55 + 0.45 * np.sin(2 * np.pi * 0.08 * t + 0.4)
    L += wind * mod * 0.07
    R += np.roll(wind, 500) * mod * 0.07

    # Campanillas suaves
    bells = [
        (0.35, 1174.66, 0.08), (0.55, 880.0, 0.06), (1.9, 1174.66, 0.06),
        (2.6, 932.33, 0.06), (4.3, 1318.5, 0.05), (5.25, 1046.5, 0.06),
        (6.7, 1567.98, 0.05), (7.15, 1174.66, 0.07), (7.3, 1760.0, 0.06),
        (7.5, 1318.5, 0.05), (8.6, 1567.98, 0.05), (9.5, 2093.0, 0.035),
    ]
    for st, f, amp in bells:
        tt = t - st
        b = note(f, tt, amp=amp, attack=0.005, decay=1.5, harmonics=(1.0, 0.3, 0.12))
        L += b * 0.75
        R += np.roll(b, 240) * 0.75

    # Subida final (título)
    riser = np.clip((t - 6.9) / 0.8, 0, 1) * np.clip((t - 6.9) / 0.25, 0, 1)
    riser = np.exp(-((t - 7.35) ** 2) / 0.03) * 0.16
    sub = np.sin(2 * np.pi * 55 * t) * riser
    L += sub
    R += sub

    # Fade in/out global
    g = np.clip(t / 0.8, 0, 1) * np.clip((duration - 0.15 - t) / 0.6, 0, 1)
    L *= g
    R *= g
    peak = max(np.abs(L).max(), np.abs(R).max(), 1e-6)
    if peak > 0.9:
        L *= 0.9 / peak
        R *= 0.9 / peak
    write_wav(os.path.join(OUT, "intro_audio.wav"), np.stack([L, R], axis=1))
    print("intro_audio.wav", duration, "s peak", round(max(np.abs(L).max(), np.abs(R).max()), 3))


def make_boss(duration=6.75):
    n = int(SR * duration)
    t = np.arange(n) / SR
    L = np.zeros(n)
    R = np.zeros(n)

    # Drone oscuro
    for f, amp in [(36.71, 0.16), (55.0, 0.09), (73.42, 0.06), (36.71 * 2.003, 0.05)]:
        d = np.sin(2 * np.pi * f * t) + 0.4 * np.clip(np.sin(2 * np.pi * f * t), -0.5, 0.5) ** 3
        trem = 0.7 + 0.3 * np.sin(2 * np.pi * 0.35 * t + f)
        L += d * trem * amp
        R += np.roll(d, 130) * trem * amp

    # Rumble marrón
    rng = np.random.default_rng(11)
    noise = rng.normal(0, 1, n)
    brown = np.cumsum(noise)
    brown = brown - np.convolve(brown, np.ones(4800) / 4800, mode="same")
    brown = lowpass(brown, 0.004)
    brown = brown / (np.abs(brown).max() + 1e-6)
    rumble = brown * (0.5 + 0.5 * np.clip((t - 0.8) / 1.5, 0, 1)) * 0.22
    L += rumble
    R += np.roll(rumble, 400)

    # Riser 1.0→2.4s
    ris = np.clip((t - 1.0) / 1.4, 0, 1) ** 2.2 * np.clip((2.55 - t) / 0.15, 0, 1)
    rf = 80 + 160 * ris
    riser = np.sin(2 * np.pi * rf * t) * 0.08 + lowpass(smooth_noise(t, 5, 0.05), 0.15) * ris * 0.22
    L += riser
    R += np.roll(riser, 300)

    # Golpe grave al incorporarse / rugido (2.35s) y al golpear (3.7s)
    def boom(t0, gain=0.55, f0=70.0):
        tt = t - t0
        e = np.clip(tt / 0.006, 0, 1) * np.exp(-np.maximum(tt, 0) / 0.55) * (tt >= 0)
        fr = f0 * np.exp(-np.maximum(tt, 0) * 1.4) + 28
        body = np.sin(2 * np.pi * fr * tt) * e
        nz = lowpass(smooth_noise(t, int(t0 * 10), 0.02), 0.05) * np.exp(-np.maximum(tt, 0) / 0.35) * (tt >= 0)
        return body * gain + nz * gain * 0.9

    L += boom(2.35, 0.55, 74.0)
    R += boom(2.37, 0.55, 74.0)
    L += boom(3.7, 0.62, 62.0)
    R += boom(3.72, 0.62, 62.0)

    # Rugido: sierra grave con vibrato y formante
    tt = t - 2.3
    roar_e = np.clip(tt / 0.12, 0, 1) * np.clip((1.5 - tt) / 0.7, 0, 1) * (tt >= 0)
    vib = 1 + 0.03 * np.sin(2 * np.pi * 7 * t)
    saw = 2 * ((52.0 * vib * t) % 1.0) - 1
    saw2 = 2 * ((77.0 * vib * t + 0.3) % 1.0) - 1
    roar = lowpass(saw * 0.6 + saw2 * 0.4, 0.06) * roar_e * 0.24
    L += roar
    R += np.roll(roar, 200)

    # Coro oscuro final (título)
    choir = pad([146.83, 174.61, 220.0, 293.66], t - 4.0, 2.6, amp=0.12, attack=0.9, release=1.0, bright=0.6)
    L += choir * 0.9
    R += choir * 1.02

    # Campanada sombría en 3.7s
    bell = note(146.83, t - 3.7, amp=0.2, attack=0.004, decay=1.5, harmonics=(1.0, 0.5, 0.25, 0.12, 0.06))
    L += bell
    R += np.roll(bell, 180)

    # Aire frío
    wind = lowpass(smooth_noise(t, 9, 0.003), 0.004)
    wind = wind / (np.abs(wind).max() + 1e-6)
    L += wind * 0.05
    R += np.roll(wind, 800) * 0.05

    g = np.clip(t / 0.5, 0, 1) * np.clip((duration - 0.1 - t) / 0.55, 0, 1)
    L *= g
    R *= g
    peak = max(np.abs(L).max(), np.abs(R).max(), 1e-6)
    if peak > 0.9:
        L *= 0.9 / peak
        R *= 0.9 / peak
    write_wav(os.path.join(OUT, "boss_audio.wav"), np.stack([L, R], axis=1))
    print("boss_audio.wav", duration, "s peak", round(max(np.abs(L).max(), np.abs(R).max()), 3))




def make_nara(duration=6.2):
    n = int(SR * duration)
    t = np.arange(n) / SR
    L = np.zeros(n)
    R = np.zeros(n)

    # Pad épico cálido (D - Bm - G -> D)
    chords = [
        (0.0, 2.3, [36.71, 73.42, 110.0, 146.83, 185.0, 220.0]),
        (1.85, 2.2, [30.87, 61.74, 92.5, 123.47, 185.0, 220.0]),
        (3.55, 2.65, [24.5, 49.0, 98.0, 123.47, 146.83, 185.0, 293.66]),
    ]
    for st, du, fr in chords:
        p = pad(fr, t - st, du, amp=0.105, attack=1.0, release=1.15, bright=0.9)
        L += p * 0.92
        R += p * 1.05

    # Drone grave
    for f, amp in [(36.71, 0.14), (36.71 * 2, 0.06)]:
        d = np.sin(2 * np.pi * f * t) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.2 * t))
        L += d * amp
        R += np.roll(d, 140) * amp

    # Coro lejano (vibrato)
    for f, amp in [(293.66, 0.055), (440.0, 0.045), (587.33, 0.035), (369.99, 0.04)]:
        vib = np.sin(2 * np.pi * f * t + 0.35 * np.sin(2 * np.pi * 4.6 * t))
        env = np.clip((t - 1.5) / 1.4, 0, 1) * np.clip((duration - 0.3 - t) / 1.2, 0, 1)
        L += vib * env * amp
        R += np.roll(vib, 190) * env * amp * 1.05

    # Tambores suaves
    def drum(t0, gain=0.4, f0=64.0):
        tt = t - t0
        e = np.clip(tt / 0.008, 0, 1) * np.exp(-np.maximum(tt, 0) / 0.4) * (tt >= 0)
        fr = f0 * np.exp(-np.maximum(tt, 0) * 1.6) + 32
        body = np.sin(2 * np.pi * fr * tt) * e
        noise = lowpass(smooth_noise(t, int(t0 * 13) + 5, 0.04), 0.12) * np.exp(-np.maximum(tt, 0) / 0.14) * (tt >= 0)
        return body * gain + noise * gain * 0.35

    for t0, g in [(0.35, 0.32), (1.75, 0.36), (2.86, 0.5), (3.62, 0.34), (4.7, 0.3)]:
        L += drum(t0, g, 60.0 if t0 != 2.86 else 72.0)
        R += drum(t0 + 0.012, g, 60.0 if t0 != 2.86 else 72.0)

    # Campanillas / cuerdas altas
    for st, f, amp in [(0.25, 587.33, 0.065), (1.55, 739.99, 0.05), (2.9, 880.0, 0.075), (2.98, 1174.66, 0.055), (4.5, 739.99, 0.05), (5.35, 1174.66, 0.04)]:
        b = note(f, t - st, amp=amp, attack=0.01, decay=1.7, harmonics=(1.0, 0.28, 0.1))
        L += b * 0.75
        R += np.roll(b, 230) * 0.75

    # Subida al título
    ris = np.exp(-((t - 2.78) ** 2) / 0.035) * 0.15
    sub = np.sin(2 * np.pi * 73.42 * t) * ris
    L += sub
    R += sub

    # Viento
    wind = lowpass(smooth_noise(t, 21, 0.003), 0.004)
    wind = wind / (np.abs(wind).max() + 1e-6)
    mod = 0.55 + 0.45 * np.sin(2 * np.pi * 0.11 * t + 0.6)
    L += wind * mod * 0.055
    R += np.roll(wind, 600) * mod * 0.055

    g = np.clip(t / 0.6, 0, 1) * np.clip((duration - 0.1 - t) / 0.6, 0, 1)
    L *= g
    R *= g
    peak = max(np.abs(L).max(), np.abs(R).max(), 1e-6)
    if peak > 0.9:
        L *= 0.9 / peak
        R *= 0.9 / peak
    write_wav(os.path.join(OUT, "nara_audio.wav"), np.stack([L, R], axis=1))
    print("nara_audio.wav", duration, "s peak", round(max(np.abs(L).max(), np.abs(R).max()), 3))


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    make_intro(10.75)
    make_boss(6.75)
    make_nara(6.2)
