"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import { RotateCcw } from "lucide-react";

interface Star {
  // Spiral arm coordinates
  arm: number;
  theta: number;
  dist: number;
  // Spatial offset jitter
  offsetX: number;
  offsetY: number;
  offsetZ: number;
  // Visual appearance
  size: number;
  baseAlpha: number;
  colorType: "core" | "blue" | "white" | "amber";
  twinkleSpeed: number;
  twinkleOffset: number;
}

const STAR_HALO_COLORS: Record<Star["colorType"], string> = {
  white: "rgba(255, 255, 255, 0.2)",
  blue: "rgba(96, 165, 250, 0.2)",
  amber: "rgba(245, 158, 11, 0.2)",
  core: "rgba(224, 242, 254, 0.22)",
};

export function AstraGalaxyCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isWarping, setIsWarping] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Interaction tracking refs (avoid re-renders during 60fps loop)
  const dragRef = useRef({
    isDown: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    rotX: 1.05, // base pitch ~60deg
    rotY: 0,    // base roll
    spinAngle: 0, // continuous galaxy angle
    velocityX: 0,
    velocityY: 0,
    spinVelocity: 0.0018,
    hoverX: 0,
    hoverY: 0,
    targetHoverX: 0,
    targetHoverY: 0,
  });

  const handleResetWarp = useCallback(() => {
    setIsWarping(true);
    dragRef.current.spinVelocity = 0.022;
    setTimeout(() => {
      dragRef.current.spinVelocity = 0.0018;
      dragRef.current.rotX = 1.05;
      dragRef.current.rotY = 0;
      setIsWarping(false);
    }, 1200);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let animId = 0;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || window.innerHeight);
    let isMobile = width < 768;
    let coreGrad: CanvasGradient | null = null;
    let coreGlowRadius = Math.min(width, height) * 0.46 * 0.3;

    const rebuildCoreGradient = () => {
      const cx = width / 2;
      const cy = height / 2;
      coreGlowRadius = Math.min(width, height) * 0.46 * 0.3;
      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreGlowRadius);
      grad.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      grad.addColorStop(0.15, "rgba(235, 245, 255, 0.78)");
      grad.addColorStop(0.4, "rgba(120, 180, 255, 0.38)");
      grad.addColorStop(0.7, "rgba(30, 90, 200, 0.14)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      coreGrad = grad;
    };

    rebuildCoreGradient();

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
      isMobile = width < 768;
      rebuildCoreGradient();
    };
    window.addEventListener("resize", handleResize);

    // Pointer event handlers for click-and-drag 3D rotation & inertia
    const onPointerDown = (clientX: number, clientY: number) => {
      dragRef.current.isDown = true;
      dragRef.current.startX = clientX;
      dragRef.current.startY = clientY;
      dragRef.current.lastX = clientX;
      dragRef.current.lastY = clientY;
      dragRef.current.velocityX = 0;
      dragRef.current.velocityY = 0;
      setIsDragging(true);
    };

    const onPointerMove = (clientX: number, clientY: number) => {
      const rect = canvas.getBoundingClientRect();
      const nx = (clientX - rect.left) / width - 0.5;
      const ny = (clientY - rect.top) / height - 0.5;
      dragRef.current.targetHoverX = nx * 0.45;
      dragRef.current.targetHoverY = ny * 0.45;

      if (!dragRef.current.isDown) return;

      const deltaX = clientX - dragRef.current.lastX;
      const deltaY = clientY - dragRef.current.lastY;

      dragRef.current.rotY += deltaX * 0.006;
      dragRef.current.rotX += deltaY * 0.006;

      dragRef.current.velocityX = deltaX * 0.006;
      dragRef.current.velocityY = deltaY * 0.006;

      dragRef.current.lastX = clientX;
      dragRef.current.lastY = clientY;
    };

    const onPointerUp = () => {
      dragRef.current.isDown = false;
      setIsDragging(false);
    };

    const handleMouseDown = (e: MouseEvent) => {
      onPointerDown(e.clientX, e.clientY);
    };

    const handleMouseMove = (e: MouseEvent) => {
      onPointerMove(e.clientX, e.clientY);
    };

    const handleMouseUp = () => {
      onPointerUp();
    };

    // Touch support for mobile / touchpads
    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        onPointerDown(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        onPointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const handleTouchEnd = () => {
      onPointerUp();
    };

    canvas.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    window.addEventListener("mouseup", handleMouseUp);

    canvas.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd);

    // Generate stars forming a 2-arm logarithmic spiral galaxy (scaled cleanly for mobile vs desktop)
    const STAR_COUNT = Math.min(
      Math.floor((width * height) / (isMobile ? 900 : 500)),
      isMobile ? 200 : 1250
    );
    const ARMS = 2;
    const ARM_SPREAD = 0.55;
    const MAX_RADIUS = Math.min(width, height) * 0.46;

    const stars: Star[] = [];

    for (let i = 0; i < STAR_COUNT; i++) {
      const isCore = Math.random() < 0.22;
      const arm = Math.floor(Math.random() * ARMS);

      const distPow = Math.pow(Math.random(), isCore ? 2.5 : 1.4);
      const dist = distPow * MAX_RADIUS;

      const spiralTheta = Math.log(Math.max(1, dist * 0.12)) * 2.2 + (arm * (Math.PI * 2)) / ARMS;
      const spread = (Math.random() - 0.5) * ARM_SPREAD * (dist / MAX_RADIUS + 0.2);
      const theta = spiralTheta + spread;

      const diskThickness = (1 - dist / MAX_RADIUS) * 45 + 8;
      const offsetZ = (Math.random() - 0.5) * diskThickness;
      const offsetX = (Math.random() - 0.5) * (isCore ? 12 : 28);
      const offsetY = (Math.random() - 0.5) * (isCore ? 12 : 28);

      let colorType: Star["colorType"] = "white";
      const randColor = Math.random();
      if (isCore || dist < MAX_RADIUS * 0.15) {
        colorType = "core";
      } else if (randColor < 0.45) {
        colorType = "blue";
      } else if (randColor < 0.72) {
        colorType = "amber";
      }

      stars.push({
        arm,
        theta,
        dist,
        offsetX,
        offsetY,
        offsetZ,
        size: isCore ? Math.random() * 2.4 + 1.2 : Math.random() * 1.8 + 0.6,
        baseAlpha: Math.random() * 0.65 + 0.35,
        colorType,
        twinkleSpeed: Math.random() * 0.04 + 0.015,
        twinkleOffset: Math.random() * Math.PI * 2,
      });
    }

    let frame = 0;
    let lastRenderTime = -100;

    const render = (now: number = performance.now()) => {
      if (!isVisible || document.hidden) {
        animId = 0;
        return;
      }

      if (isMobile && now - lastRenderTime < 32) {
        animId = requestAnimationFrame(render);
        return;
      }
      lastRenderTime = now;

      frame++;

      const state = dragRef.current;

      // Handle drag inertia and momentum damping
      if (!state.isDown) {
        state.rotY += state.velocityX;
        state.rotX += state.velocityY;
        state.velocityX *= 0.94;
        state.velocityY *= 0.94;

        // Soft spring back towards base pitch if dragged extremely far vertically
        state.rotX += (1.05 - state.rotX) * 0.015;
      }

      // Continuous galaxy axial spin
      state.spinAngle += state.spinVelocity;

      // Smooth hover parallax interpolation
      state.hoverX += (state.targetHoverX - state.hoverX) * 0.06;
      state.hoverY += (state.targetHoverY - state.hoverY) * 0.06;

      ctx.clearRect(0, 0, width, height);

      const centerX = width / 2;
      const centerY = height / 2;

      // Combine user 3D drag rotations with hover tilt
      const finalPitch = state.rotX + state.hoverY * 0.45;
      const finalRoll = state.rotY + state.hoverX * 0.45;

      const cosPitch = Math.cos(finalPitch);
      const sinPitch = Math.sin(finalPitch);
      const cosRoll = Math.cos(finalRoll);
      const sinRoll = Math.sin(finalRoll);

      // 1. Draw Central Brilliant Core Glow (reuses cached gradient)
      if (coreGrad) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreGlowRadius, 0, Math.PI * 2);
        ctx.fillStyle = coreGrad;
        ctx.fill();
      }

      // 2. Render all 2,800 stars
      for (let i = 0; i < stars.length; i++) {
        const star = stars[i];

        // Current rotated angle around galaxy axis
        const currentAngle = star.theta + state.spinAngle;
        const rawX = Math.cos(currentAngle) * star.dist + star.offsetX;
        const rawY = Math.sin(currentAngle) * star.dist + star.offsetY;
        const rawZ = star.offsetZ;

        // 3D rotation projection (pitch around X, roll around Z)
        const tiltedY = rawY * cosPitch - rawZ * sinPitch;
        const tiltedZ = rawY * sinPitch + rawZ * cosPitch;

        const screenX = centerX + (rawX * cosRoll - tiltedY * sinRoll);
        const screenY = centerY + (rawX * sinRoll + tiltedY * cosRoll);

        // Depth perspective scale
        const fov = 800;
        const depthScale = Math.max(0.4, (fov + tiltedZ) / fov);

        // Dynamic star twinkling
        const twinkle = Math.sin(frame * star.twinkleSpeed + star.twinkleOffset) * 0.25;
        const finalAlpha = Math.min(1, Math.max(0.1, star.baseAlpha + twinkle));
        const finalSize = Math.max(0.5, star.size * depthScale);

        // Color styling according to star type (avoid per-frame string replace allocations)
        let fillStyle = `rgba(255, 255, 255, ${finalAlpha})`;

        if (star.colorType === "blue") {
          fillStyle = `rgba(147, 197, 253, ${finalAlpha})`;
        } else if (star.colorType === "amber") {
          fillStyle = `rgba(253, 224, 71, ${finalAlpha})`;
        } else if (star.colorType === "core") {
          fillStyle = `rgba(255, 255, 255, ${Math.min(1, finalAlpha * 1.3)})`;
        }

        // High-performance soft radial halo without expensive shadowBlur
        if (star.size > 1.7) {
          ctx.beginPath();
          ctx.arc(screenX, screenY, finalSize * 2.2, 0, Math.PI * 2);
          ctx.fillStyle = STAR_HALO_COLORS[star.colorType];
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(screenX, screenY, finalSize, 0, Math.PI * 2);
        ctx.fillStyle = fillStyle;
        ctx.fill();
      }

      if (isVisible) {
        animId = requestAnimationFrame(render);
      }
    };

    let isVisible = true;
    const startIfVisible = () => {
      if (isVisible && !document.hidden && !animId) {
        animId = requestAnimationFrame(render);
      }
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        startIfVisible();
      },
      { threshold: 0.05 }
    );
    observer.observe(canvas);
    document.addEventListener("visibilitychange", startIfVisible);

    animId = requestAnimationFrame(render);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", startIfVisible);
      if (animId) cancelAnimationFrame(animId);
      window.removeEventListener("resize", handleResize);
      canvas.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      canvas.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  }, []);

  return (
    <div className="absolute inset-0 pointer-events-auto overflow-hidden">
      <canvas
        ref={canvasRef}
        className={`w-full h-full block transition-opacity duration-300 ${
          isDragging ? "cursor-grabbing" : "cursor-grab"
        }`}
        title="Click and drag to rotate galaxy in 3D"
      />

      {/* Replay / Galaxy Warp Trigger in Bottom-Right Corner (Matches OpenAI Astra) */}
      <button
        onClick={handleResetWarp}
        disabled={isWarping}
        title="Replay Galaxy Dynamics"
        className="absolute bottom-6 right-6 z-20 flex size-9 items-center justify-center rounded-full bg-white/10 hover:bg-white/20 active:scale-95 border border-white/20 text-white backdrop-blur-md transition-all shadow-lg cursor-pointer"
        aria-label="Replay Galaxy Dynamics"
      >
        <RotateCcw
          className={`size-4 transition-transform duration-700 ${
            isWarping ? "rotate-[-360deg] text-cyan-400" : ""
          }`}
        />
      </button>
    </div>
  );
}
