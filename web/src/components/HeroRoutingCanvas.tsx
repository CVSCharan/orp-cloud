import { useEffect, useRef } from "react";

interface Node3D {
  x: number;
  y: number;
  z: number;
  layer: 0 | 1 | 2;
  phase: number;
}

interface Edge {
  a: number;
  b: number;
}

interface Pulse {
  edgeIdx: number;
  t: number;
  speed: number;
}

function buildRoutingLattice(): { nodes: Node3D[]; edges: Edge[]; pulses: Pulse[] } {
  const nodes: Node3D[] = [];
  const layerXs = [-340, 0, 340];
  const counts = [8, 10, 8];

  counts.forEach((count, layerIdx) => {
    const lx = layerXs[layerIdx] ?? 0;
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2 + layerIdx * 0.45;
      const radiusY = 120 + (i % 3) * 48;
      const radiusZ = 110 + ((i + 1) % 3) * 45;
      nodes.push({
        x: lx + ((i % 2 === 0 ? 1 : -1) * 28),
        y: Math.sin(angle) * radiusY,
        z: Math.cos(angle) * radiusZ,
        layer: layerIdx as 0 | 1 | 2,
        phase: i * 0.7 + layerIdx * 1.1,
      });
    }
  });

  const edges: Edge[] = [];
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      const layerDiff = Math.abs(a.layer - b.layer);
      if (layerDiff > 1) continue;
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dz = a.z - b.z;
      const dist = Math.hypot(dx, dy, dz);
      if ((layerDiff === 0 && dist < 210) || (layerDiff === 1 && dist < 420)) {
        edges.push({ a: i, b: j });
      }
    }
  }

  const pulses: Pulse[] = edges
    .filter((_, idx) => idx % 3 === 0)
    .slice(0, 14)
    .map((_, idx) => ({
      edgeIdx: (idx * 3) % Math.max(1, edges.length),
      t: (idx * 0.19) % 1,
      speed: 0.0035 + (idx % 4) * 0.0009,
    }));

  return { nodes, edges, pulses };
}

export function HeroRoutingCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let ctx: CanvasRenderingContext2D | null = null;
    try {
      ctx = canvas.getContext("2d");
    } catch {
      ctx = null;
    }
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    const { nodes, edges, pulses } = buildRoutingLattice();

    let width = 0;
    let height = 0;
    let rafId = 0;
    let visible = true;
    let targetYaw = 0;
    let targetPitch = 0;
    let yaw = 0;
    let pitch = 0;
    let tick = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const project = (x: number, y: number, z: number, ry: number, rx: number) => {
      const cosY = Math.cos(ry);
      const sinY = Math.sin(ry);
      const x1 = x * cosY - z * sinY;
      const z1 = z * cosY + x * sinY;

      const cosX = Math.cos(rx);
      const sinX = Math.sin(rx);
      const y2 = y * cosX - z1 * sinX;
      const z2 = z1 * cosX + y * sinX;

      const focal = 560;
      const depth = focal + z2 + 260;
      const scale = focal / Math.max(120, depth);
      return {
        sx: width * 0.5 + x1 * scale,
        sy: height * 0.44 + y2 * scale,
        scale,
        depth: z2,
      };
    };

    const drawFrame = () => {
      const isDark = document.documentElement.classList.contains("dark");
      ctx.clearRect(0, 0, width, height);

      yaw += (targetYaw - yaw) * 0.06;
      pitch += (targetPitch - pitch) * 0.06;
      const autoYaw = yaw + Math.sin(tick * 0.005) * 0.08;
      const autoPitch = pitch + Math.cos(tick * 0.004) * 0.04;

      const projected = nodes.map((n) => {
        const bob = Math.sin(tick * 0.015 + n.phase) * 6;
        return {
          ...project(n.x, n.y + bob, n.z, autoYaw, autoPitch),
          layer: n.layer,
        };
      });

      // Draw 3D lattice edges
      ctx.lineWidth = 1;
      for (const edge of edges) {
        const p1 = projected[edge.a]!;
        const p2 = projected[edge.b]!;
        const alpha = Math.max(0.05, Math.min(0.24, ((p1.scale + p2.scale) * 0.5 - 0.5) * 0.45));
        ctx.strokeStyle = isDark
          ? `rgba(52, 211, 153, ${alpha.toFixed(3)})`
          : `rgba(5, 150, 105, ${(alpha * 0.85).toFixed(3)})`;
        ctx.beginPath();
        ctx.moveTo(p1.sx, p1.sy);
        ctx.lineTo(p2.sx, p2.sy);
        ctx.stroke();
      }

      // Draw traveling AI routing packets
      for (const p of pulses) {
        const edge = edges[p.edgeIdx];
        if (!edge) continue;
        const p1 = projected[edge.a]!;
        const p2 = projected[edge.b]!;
        const px = p1.sx + (p2.sx - p1.sx) * p.t;
        const py = p1.sy + (p2.sy - p1.sy) * p.t;
        const r = Math.max(1.8, 3.2 * ((p1.scale + p2.scale) * 0.5));

        ctx.fillStyle = isDark ? "rgba(52, 211, 153, 0.9)" : "rgba(5, 150, 105, 0.85)";
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();

        if (!reducedMotion) {
          p.t = (p.t + p.speed) % 1;
        }
      }

      // Draw 3D nodes
      for (const pt of projected) {
        const r = Math.max(1.5, (pt.layer === 1 ? 3.2 : 2.3) * pt.scale);
        const alpha = Math.max(0.2, Math.min(0.85, pt.scale * 0.75));
        ctx.fillStyle =
          pt.layer === 1
            ? isDark
              ? `rgba(16, 185, 129, ${alpha.toFixed(3)})`
              : `rgba(5, 150, 105, ${alpha.toFixed(3)})`
            : isDark
              ? `rgba(161, 161, 170, ${(alpha * 0.65).toFixed(3)})`
              : `rgba(113, 113, 122, ${(alpha * 0.55).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(pt.sx, pt.sy, r, 0, Math.PI * 2);
        ctx.fill();
      }

      tick += 1;
    };

    const loop = () => {
      if (visible && !reducedMotion) {
        drawFrame();
        rafId = window.requestAnimationFrame(loop);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      targetYaw = nx * 0.28;
      targetPitch = -ny * 0.2;
    };

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              const isIntersecting = entries[0]?.isIntersecting ?? true;
              visible = isIntersecting;
              if (visible && !reducedMotion && !rafId) {
                rafId = window.requestAnimationFrame(loop);
              } else if (!visible && rafId) {
                window.cancelAnimationFrame(rafId);
                rafId = 0;
              }
            },
            { threshold: 0.05 },
          )
        : null;

    resize();
    drawFrame();
    if (!reducedMotion) {
      rafId = window.requestAnimationFrame(loop);
    }

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    observer?.observe(canvas);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
      observer?.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full opacity-75 [mask-image:radial-gradient(ellipse_at_center,black_38%,transparent_80%)]"
    />
  );
}
