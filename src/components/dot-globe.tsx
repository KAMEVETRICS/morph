"use client";

import { useEffect, useRef } from "react";

interface DotGlobeProps {
  /** Accelerates rotation and lights up pulsing signal pings while ingesting/streaming. */
  active?: boolean;
  /** Increment to spawn a crisp coordinate ping ring (e.g. whenever a Monid receipt arrives). */
  pulseCount?: number;
  /** Dark theme inversion. */
  dark?: boolean;
  /** Optional extra className for sizing/positioning. */
  className?: string;
}

interface GlobePoint {
  x: number;
  y: number;
  z: number;
  weight: number;
  isLand: boolean;
}

interface PulseRing {
  lat: number;
  lon: number;
  bornAt: number;
}

// Lightweight organic continent approximation (lat, lon in degrees, radiusX, radiusY, strength)
const LAND_BLOBS: Array<[number, number, number, number, number]> = [
  // North America
  [48, -105, 28, 19, 1.0],
  [37, -95, 22, 13, 0.95],
  [22, -102, 10, 10, 0.8],
  [62, -145, 16, 9, 0.85],
  [58, -75, 18, 12, 0.85],
  // Greenland
  [73, -42, 15, 9, 0.95],
  // South America
  [-8, -58, 16, 15, 1.0],
  [-24, -60, 12, 15, 0.9],
  [-42, -68, 7, 13, 0.85],
  // Europe
  [51, 14, 18, 10, 0.95],
  [62, 18, 12, 10, 0.85],
  [42, -4, 9, 6, 0.8],
  // Africa
  [18, 14, 22, 15, 1.0],
  [0, 24, 14, 14, 0.95],
  [-20, 24, 11, 15, 0.95],
  [8, 42, 9, 9, 0.8],
  // Eurasia / Asia
  [56, 65, 34, 15, 1.0],
  [60, 115, 34, 14, 0.95],
  [38, 102, 26, 15, 1.0],
  [28, 52, 16, 12, 0.9],
  [20, 78, 12, 13, 0.95],
  [16, 102, 10, 12, 0.85],
  [36, 138, 7, 8, 0.75],
  [64, 155, 16, 9, 0.8],
  // SE Asia / Indonesia
  [-2, 115, 14, 5, 0.72],
  // Australia
  [-25, 134, 18, 11, 1.0],
  // Antarctica
  [-82, 0, 180, 11, 0.88],
];

function pseudoNoise(lat: number, lon: number): number {
  const a = Math.sin(lat * 0.27 + lon * 0.19) * Math.cos(lon * 0.31 - lat * 0.13);
  const b = Math.sin(lat * 0.63 - lon * 0.47) * 0.5;
  return (a + b) * 0.22;
}

function sampleLand(latDeg: number, lonDeg: number): number {
  let maxVal = 0;
  for (const [cLat, cLon, rLon, rLat, str] of LAND_BLOBS) {
    let dLon = lonDeg - cLon;
    if (dLon > 180) dLon -= 360;
    if (dLon < -180) dLon += 360;
    const dLat = latDeg - cLat;
    const distSq = (dLon * dLon) / (rLon * rLon) + (dLat * dLat) / (rLat * rLat);
    if (distSq < 1.8) {
      const v = Math.exp(-distSq * 1.65) * str;
      if (v > maxVal) maxVal = v;
    }
  }
  return maxVal + pseudoNoise(latDeg, lonDeg);
}

function buildGlobePoints(count: number): GlobePoint[] {
  const points: GlobePoint[] = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = goldenAngle * i;
    const x = Math.cos(theta) * r;
    const z = Math.sin(theta) * r;

    const latDeg = Math.asin(y) * (180 / Math.PI);
    const lonDeg = Math.atan2(z, x) * (180 / Math.PI);
    const density = sampleLand(latDeg, lonDeg);

    if (density > 0.41) {
      points.push({ x, y, z, weight: Math.min(1, (density - 0.35) * 1.4), isLand: true });
    } else if (i % 7 === 0) {
      // Very sparse micro-graticule flecks over ocean for sculptural sphere depth
      points.push({ x, y, z, weight: 0.14, isLand: false });
    }
  }
  return points;
}

const STATIC_POINTS = buildGlobePoints(5200);

export function DotGlobe({ active = false, pulseCount = 0, dark = false, className = "" }: DotGlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({
    rotY: -0.9,
    rotX: 0.24,
    velY: 0,
    velX: 0,
    targetTiltX: 0.24,
    pointerX: -9999,
    pointerY: -9999,
    dragging: false,
    lastX: 0,
    lastY: 0,
    active,
    dark,
    pulses: [] as PulseRing[],
  });

  useEffect(() => {
    stateRef.current.active = active;
  }, [active]);

  useEffect(() => {
    stateRef.current.dark = dark;
  }, [dark]);

  useEffect(() => {
    if (pulseCount > 0) {
      const pick = LAND_BLOBS[pulseCount % LAND_BLOBS.length];
      stateRef.current.pulses.push({
        lat: (pick[0] * Math.PI) / 180,
        lon: (pick[1] * Math.PI) / 180,
        bornAt: performance.now(),
      });
      if (stateRef.current.pulses.length > 8) {
        stateRef.current.pulses.shift();
      }
    }
  }, [pulseCount]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = rect.width;
      height = rect.height;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const st = stateRef.current;
      st.pointerX = px;
      st.pointerY = py;

      if (rect.height > 0) {
        const ny = (py / rect.height - 0.5) * 2;
        st.targetTiltX = 0.22 + ny * 0.22;
      }

      if (st.dragging) {
        const dx = e.clientX - st.lastX;
        const dy = e.clientY - st.lastY;
        st.rotY += dx * 0.0055;
        st.rotX = Math.max(-0.9, Math.min(0.9, st.rotX + dy * 0.0045));
        st.velY = dx * 0.0012;
        st.velX = dy * 0.0008;
        st.lastX = e.clientX;
        st.lastY = e.clientY;
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && target.closest("input, button, a, select, textarea, label")) return;
      const st = stateRef.current;
      st.dragging = true;
      st.lastX = e.clientX;
      st.lastY = e.clientY;
    };

    const onPointerUp = () => {
      stateRef.current.dragging = false;
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });

    const render = (now: number) => {
      const st = stateRef.current;
      if (!st.dragging) {
        const baseSpeed = st.active ? 0.0075 : 0.0016;
        st.rotY += baseSpeed + st.velY;
        st.rotX += (st.targetTiltX - st.rotX) * 0.03 + st.velX;
        st.velY *= 0.94;
        st.velX *= 0.94;
      }

      ctx.clearRect(0, 0, width, height);
      if (width < 10 || height < 10) {
        rafId = requestAnimationFrame(render);
        return;
      }

      const cx = width * 0.5;
      const cy = height * 0.54;
      const radius = Math.min(width, height) * 0.45;
      const isDark = st.dark;

      // 1. Soft sculptural sphere base matching gallery alabaster reference
      const grad = ctx.createRadialGradient(
        cx - radius * 0.24,
        cy - radius * 0.28,
        radius * 0.06,
        cx,
        cy,
        radius,
      );
      if (isDark) {
        grad.addColorStop(0, "rgba(38, 38, 43, 0.92)");
        grad.addColorStop(0.62, "rgba(22, 22, 26, 0.88)");
        grad.addColorStop(0.92, "rgba(15, 15, 18, 0.84)");
        grad.addColorStop(1, "rgba(9, 9, 11, 0.65)");
      } else {
        grad.addColorStop(0, "rgba(255, 255, 255, 0.96)");
        grad.addColorStop(0.58, "rgba(247, 247, 248, 0.9)");
        grad.addColorStop(0.88, "rgba(235, 235, 238, 0.86)");
        grad.addColorStop(1, "rgba(224, 224, 228, 0.72)");
      }

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      // Delicate inner/outer rim highlight
      ctx.lineWidth = 1;
      ctx.strokeStyle = isDark ? "rgba(255,255,255,0.07)" : "rgba(255,255,255,0.95)";
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cx, cy, radius + 0.5, 0, Math.PI * 2);
      ctx.strokeStyle = isDark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.045)";
      ctx.stroke();

      // Subtle contact shadow below sphere
      const shadowGrad = ctx.createRadialGradient(
        cx,
        cy + radius * 1.02,
        radius * 0.1,
        cx,
        cy + radius * 1.02,
        radius * 0.72,
      );
      shadowGrad.addColorStop(0, isDark ? "rgba(0,0,0,0.45)" : "rgba(0,0,0,0.06)");
      shadowGrad.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = shadowGrad;
      ctx.fillRect(cx - radius, cy + radius * 0.85, radius * 2, radius * 0.4);
      ctx.restore();

      // 2. Project rotating halftone continent dots
      const cosY = Math.cos(st.rotY);
      const sinY = Math.sin(st.rotY);
      const cosX = Math.cos(st.rotX);
      const sinX = Math.sin(st.rotX);

      for (let i = 0; i < STATIC_POINTS.length; i++) {
        const p = STATIC_POINTS[i];
        // Rotate Y then X
        const x1 = p.x * cosY - p.z * sinY;
        const z1 = p.x * sinY + p.z * cosY;
        const y2 = p.y * cosX - z1 * sinX;
        const z2 = p.y * sinX + z1 * cosX;

        if (z2 < -0.08) continue; // cull back hemisphere

        const sx = cx + x1 * radius;
        const sy = cy - y2 * radius;
        const depth = Math.max(0, Math.min(1, (z2 + 0.08) / 1.08));

        // Soft cursor interaction: nearby dots darken and subtly expand
        const dx = sx - st.pointerX;
        const dy = sy - st.pointerY;
        const distSq = dx * dx + dy * dy;
        const hoverRadius = 115;
        let boost = 0;
        if (distSq < hoverRadius * hoverRadius) {
          boost = 1 - Math.sqrt(distSq) / hoverRadius;
          boost = boost * boost;
        }

        // Fade dots very gently right in the center behind the headline for razor legibility
        const cdx = (sx - cx) / (radius * 0.52);
        const cdy = (sy - (cy - radius * 0.02)) / (radius * 0.34);
        const centerDist = Math.sqrt(cdx * cdx + cdy * cdy);
        const centerFade = st.active ? 1 : Math.min(1, Math.max(0.28, (centerDist - 0.35) / 0.75));

        const baseAlpha = p.isLand
          ? (isDark ? 0.14 : 0.09) + depth * p.weight * (isDark ? 0.36 : 0.24)
          : depth * (isDark ? 0.09 : 0.055);
        const alpha = Math.min(0.88, baseAlpha * centerFade + boost * (p.isLand ? 0.42 : 0.14));
        const dotR = (p.isLand ? 0.85 + p.weight * 0.65 * depth : 0.55) + boost * 1.1;

        ctx.fillStyle = isDark
          ? `rgba(228, 228, 231, ${alpha.toFixed(3)})`
          : `rgba(24, 24, 27, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, dotR, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Expanding Monid signal ping rings
      const activePulses: PulseRing[] = [];
      for (const pulse of st.pulses) {
        const age = now - pulse.bornAt;
        if (age > 2400) continue;
        activePulses.push(pulse);

        const t = age / 2400;
        const px0 = Math.cos(pulse.lat) * Math.cos(pulse.lon);
        const py0 = Math.sin(pulse.lat);
        const pz0 = Math.cos(pulse.lat) * Math.sin(pulse.lon);
        const x1 = px0 * cosY - pz0 * sinY;
        const z1 = px0 * sinY + pz0 * cosY;
        const y2 = py0 * cosX - z1 * sinX;
        const z2 = py0 * sinX + z1 * cosX;
        if (z2 < 0) continue;

        const sx = cx + x1 * radius;
        const sy = cy - y2 * radius;
        const ringAlpha = (1 - t) * 0.7;
        ctx.beginPath();
        ctx.arc(sx, sy, 3 + t * 38, 0, Math.PI * 2);
        ctx.strokeStyle = isDark
          ? `rgba(255, 255, 255, ${ringAlpha.toFixed(3)})`
          : `rgba(24, 24, 27, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(sx, sy, 2.8, 0, Math.PI * 2);
        ctx.fillStyle = isDark
          ? `rgba(255, 255, 255, ${((1 - t) * 0.95).toFixed(3)})`
          : `rgba(24, 24, 27, ${((1 - t) * 0.95).toFixed(3)})`;
        ctx.fill();
      }
      st.pulses = activePulses;

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
