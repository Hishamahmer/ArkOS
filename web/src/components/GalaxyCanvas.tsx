import { useEffect, useRef } from "react";

export function GalaxyCanvas({ reducedMotion = false }: { reducedMotion?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    const stars = Array.from({ length: 85 }, (_, i) => ({
      x: ((i * 197.3) % 1000) / 1000,
      y: ((i * 353.7) % 1000) / 1000,
      r: 0.6 + (i % 4) * 0.45,
      speed: 0.2 + (i % 5) * 0.12,
      phase: i * 0.7,
    }));

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * window.devicePixelRatio));
      canvas.height = Math.max(1, Math.floor(rect.height * window.devicePixelRatio));
      ctx.setTransform(window.devicePixelRatio, 0, 0, window.devicePixelRatio, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const draw = (time: number) => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      ctx.clearRect(0, 0, w, h);

      const isDark = document.documentElement.classList.contains("dark");
      const accent = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim() || "#7c3aed";

      // Soft cosmos glow orbs
      const g1 = ctx.createRadialGradient(w * 0.28, h * 0.2, 10, w * 0.28, h * 0.2, Math.max(w, h) * 0.55);
      g1.addColorStop(0, isDark ? "rgba(139, 92, 246, 0.16)" : "rgba(168, 85, 247, 0.10)");
      g1.addColorStop(1, "transparent");
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(w * 0.75, h * 0.35, 10, w * 0.75, h * 0.35, Math.max(w, h) * 0.45);
      g2.addColorStop(0, isDark ? "rgba(224, 164, 88, 0.11)" : "rgba(56, 189, 248, 0.09)");
      g2.addColorStop(1, "transparent");
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      // Subtle twinkling stars
      for (const s of stars) {
        const twinkle = reducedMotion ? 0.55 : 0.3 + 0.55 * (0.5 + 0.5 * Math.sin(time * 0.0012 * s.speed + s.phase));
        ctx.beginPath();
        ctx.arc(s.x * w, s.y * h * 0.75, s.r, 0, Math.PI * 2);
        ctx.fillStyle = isDark ? `rgba(255,255,255,${twinkle * 0.55})` : accent;
        ctx.globalAlpha = isDark ? 1 : twinkle * 0.22;
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (!reducedMotion) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [reducedMotion]);

  return <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" aria-hidden="true" />;
}
