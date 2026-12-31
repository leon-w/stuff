// Sound, vibration and keeping the screen on.

import { useEffect } from "react";

let audio: AudioContext | null = null;

/** Browsers only allow sound after a tap, so this has to be called from one. */
export function unlockSound() {
    audio ??= new AudioContext();
    if (audio.state !== "running") {
        void audio.resume();
    }
}

function tone(frequency: number, length: number, volume: number, delay = 0, type: OscillatorType = "sine") {
    if (!audio) return;
    const start = audio.currentTime + delay;
    const oscillator = audio.createOscillator();
    const gain = audio.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain).connect(audio.destination);
    oscillator.start(start);
    oscillator.stop(start + length);
}

export const sounds = {
    roll: () => tone(1100, 0.03, 0.12, 0, "triangle"),
    landed: () => [660, 990].forEach((f, i) => tone(f, 0.5, 0.3, i * 0.09)),
    second: () => tone(880, 0.09, 0.3, 0, "triangle"),
    // a church bell: a few tones that do not quite fit together
    over: () =>
        [0, 0.55, 1.1].forEach(delay =>
            [
                [294, 0.35],
                [588, 0.3],
                [705, 0.2],
                [1180, 0.12],
            ].forEach(([f, volume]) => tone(f, 1.8, volume, delay))
        ),
};

/** Only works on Android, iPhones do not offer it to web pages. */
export function vibrate(pattern: number | number[]) {
    if (audio) {
        navigator.vibrate?.(pattern);
    }
}

export function useWakeLock(active: boolean) {
    useEffect(() => {
        if (!active || !("wakeLock" in navigator)) return;
        let lock: WakeLockSentinel | null = null;
        let done = false;
        const request = async () => {
            if (document.visibilityState !== "visible") return;
            try {
                const next = await navigator.wakeLock.request("screen");
                if (done) void next.release();
                else lock = next;
            } catch {
                // not allowed, for example in battery saving mode
            }
        };
        void request();
        // the lock is lost whenever the page is hidden
        document.addEventListener("visibilitychange", request);
        return () => {
            done = true;
            document.removeEventListener("visibilitychange", request);
            void lock?.release();
        };
    }, [active]);
}
