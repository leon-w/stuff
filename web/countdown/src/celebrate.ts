import { COLORS } from "./countdowns";

let audio: AudioContext | undefined;

// browsers only allow sound after the user has interacted with the page
for (const event of ["pointerdown", "keydown"]) {
    window.addEventListener(event, () => (audio ??= new AudioContext()).resume(), { passive: true });
}

export function playChime() {
    if (audio?.state !== "running") return;
    [523.25, 659.25, 783.99, 1046.5].forEach((frequency, i) => {
        const start = audio!.currentTime + i * 0.16;
        const oscillator = new OscillatorNode(audio!, { type: "triangle", frequency });
        const gain = new GainNode(audio!, { gain: 0 });
        gain.gain.setValueAtTime(0, start);
        gain.gain.linearRampToValueAtTime(0.25, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 1.4);
        oscillator.connect(gain).connect(audio!.destination);
        oscillator.start(start);
        oscillator.stop(start + 1.5);
    });
}

export function throwConfetti() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = document.createElement("canvas");
    canvas.className = "confetti";
    canvas.width = innerWidth;
    canvas.height = innerHeight;
    document.body.append(canvas);
    const context = canvas.getContext("2d")!;

    const colors = Object.values(COLORS).map(({ bg }) => bg);
    const pieces = Array.from({ length: 220 }, (_, i) => {
        const fromLeft = i % 2 === 0;
        const speed = (0.6 + Math.random() * 0.9) * Math.max(innerHeight, 600) * 1.25;
        const angle = (fromLeft ? -60 : -120) + (Math.random() - 0.5) * 45;
        return {
            x: fromLeft ? 0 : innerWidth,
            y: innerHeight,
            vx: Math.cos((angle * Math.PI) / 180) * speed,
            vy: Math.sin((angle * Math.PI) / 180) * speed,
            size: 10 + Math.random() * 16,
            turn: Math.random() * 6,
            spin: (Math.random() - 0.5) * 12,
            color: colors[i % colors.length],
        };
    });

    let last = performance.now();
    requestAnimationFrame(function draw(time) {
        const dt = Math.min(0.05, Math.max(0, time - last) / 1000);
        last = time;
        context.clearRect(0, 0, canvas.width, canvas.height);
        for (const piece of pieces) {
            piece.vy += 900 * dt;
            piece.vx *= 1 - 0.9 * dt;
            piece.vy *= 1 - 0.9 * dt;
            piece.x += piece.vx * dt;
            piece.y += piece.vy * dt;
            piece.turn += piece.spin * dt;
            context.save();
            context.translate(piece.x, piece.y);
            context.rotate(piece.turn);
            context.scale(1, Math.cos(piece.turn * 1.7));
            context.fillStyle = piece.color;
            context.fillRect(-piece.size / 2, -piece.size / 4, piece.size, piece.size / 2);
            context.restore();
        }
        if (pieces.some(({ y, vy }) => y < canvas.height + 30 || vy < 0)) requestAnimationFrame(draw);
        else canvas.remove();
    });
}
