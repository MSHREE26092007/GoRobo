"use client";

import React, { useEffect, useRef } from "react";

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  baseRadius: number;
  color: string;
  alpha: number;
  pulseSpeed: number;
  pulseOffset: number;
}

const PARTICLE_COLORS = [
  "rgba(16, 185, 129, ", // Emerald
  "rgba(6, 182, 212, ",  // Cyan
  "rgba(14, 165, 233, ", // Sky
  "rgba(139, 92, 246, ", // Violet
  "rgba(20, 184, 166, ", // Teal
];

export function AstraCanvasBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    // Check for reduced motion preference
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    let animationFrameId = 0;
    let isVisible = true;
    let width = (canvas.width = canvas.parentElement?.clientWidth || window.innerWidth);
    let height = (canvas.height = canvas.parentElement?.clientHeight || window.innerHeight);
    let isMobile = width < 768;

    // Mouse tracking for interactive physics field
    const mouse = {
      x: width / 2,
      y: height / 2,
      targetX: width / 2,
      targetY: height / 2,
      isHovered: false,
      radius: 180,
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      mouse.targetX = e.clientX - rect.left;
      mouse.targetY = e.clientY - rect.top;
      mouse.isHovered = true;
    };

    const handleMouseLeave = () => {
      mouse.isHovered = false;
    };

    const parent = canvas.parentElement;
    if (parent && !isMobile) {
      parent.addEventListener("mousemove", handleMouseMove, { passive: true });
      parent.addEventListener("mouseleave", handleMouseLeave, { passive: true });
    }

    // Initialize particles (scaled to canvas size; lightweight budget on mobile)
    let particles: Particle[] = [];

    const initParticles = () => {
      const count = isMobile
        ? Math.min(Math.floor((width * height) / 26000), 22)
        : Math.min(Math.floor((width * height) / 14000), 75);
      particles = [];
      for (let i = 0; i < count; i++) {
        const color = PARTICLE_COLORS[Math.floor(Math.random() * PARTICLE_COLORS.length)];
        const baseRadius = Math.random() * 2 + 1.2;
        particles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.45,
          vy: (Math.random() - 0.5) * 0.45,
          radius: baseRadius,
          baseRadius,
          color,
          alpha: Math.random() * 0.45 + 0.2,
          pulseSpeed: Math.random() * 0.02 + 0.01,
          pulseOffset: Math.random() * Math.PI * 2,
        });
      }
    };

    const handleResize = () => {
      if (!canvas || !canvas.parentElement) return;
      width = canvas.width = canvas.parentElement.clientWidth;
      height = canvas.height = canvas.parentElement.clientHeight;
      isMobile = width < 768;
      initParticles();
    };

    window.addEventListener("resize", handleResize, { passive: true });

    initParticles();

    let frame = 0;
    let lastDrawTime = 0;

    const render = (now: number) => {
      if (!isVisible || document.hidden) {
        animationFrameId = 0;
        return;
      }

      if (isMobile && now - lastDrawTime < 38) {
        animationFrameId = requestAnimationFrame(render);
        return;
      }
      lastDrawTime = now;

      frame++;
      ctx.clearRect(0, 0, width, height);

      // Smooth mouse interpolation
      mouse.x += (mouse.targetX - mouse.x) * 0.08;
      mouse.y += (mouse.targetY - mouse.y) * 0.08;

      // Draw interactive connections
      const maxConnectDistance = isMobile ? 110 : 140;
      const maxConnectDistanceSq = maxConnectDistance * maxConnectDistance;

      for (let i = 0; i < particles.length; i++) {
        const p1 = particles[i];

        // Update particle position
        p1.x += p1.vx;
        p1.y += p1.vy;

        // Bounce off bounds with slight margin
        if (p1.x < 0 || p1.x > width) p1.vx *= -1;
        if (p1.y < 0 || p1.y > height) p1.vy *= -1;

        // Pulse size
        p1.radius = p1.baseRadius + Math.sin(frame * p1.pulseSpeed + p1.pulseOffset) * 0.7;

        // Interactive mouse interaction (magnetic attraction & glow)
        if (!isMobile && mouse.isHovered) {
          const dx = mouse.x - p1.x;
          const dy = mouse.y - p1.y;
          const dist = Math.sqrt(dx * dx + dy * dy);

          if (dist < mouse.radius) {
            const force = (1 - dist / mouse.radius) * 0.03;
            p1.x += dx * force;
            p1.y += dy * force;

            // Connect particle to cursor with glowing beam
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(mouse.x, mouse.y);
            const beamAlpha = (1 - dist / mouse.radius) * 0.35;
            ctx.strokeStyle = `rgba(16, 185, 129, ${beamAlpha})`;
            ctx.lineWidth = 1.2;
            ctx.stroke();
          }
        }

        // Draw particle node (avoid expensive shadowBlur rasterization on mobile)
        ctx.beginPath();
        ctx.arc(p1.x, p1.y, Math.max(0.5, p1.radius), 0, Math.PI * 2);
        ctx.fillStyle = `${p1.color}${p1.alpha})`;
        if (!isMobile) {
          ctx.shadowColor = `${p1.color}0.8)`;
          ctx.shadowBlur = 8;
        }
        ctx.fill();
        if (!isMobile) {
          ctx.shadowBlur = 0;
        }

        // Draw inter-particle connection lines
        for (let j = i + 1; j < particles.length; j++) {
          const p2 = particles[j];
          const dx = p1.x - p2.x;
          const dy = p1.y - p2.y;
          const distSq = dx * dx + dy * dy;

          if (distSq < maxConnectDistanceSq) {
            const dist = Math.sqrt(distSq);
            const lineAlpha = (1 - dist / maxConnectDistance) * 0.16;
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.strokeStyle = `rgba(16, 185, 129, ${lineAlpha})`;
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
        }
      }

      animationFrameId = requestAnimationFrame(render);
    };

    const startIfNeeded = () => {
      if (isVisible && !document.hidden && !animationFrameId) {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisible = entry.isIntersecting;
        startIfNeeded();
      },
      { threshold: 0.01 }
    );
    observer.observe(canvas);

    const handleVisibilityChange = () => {
      startIfNeeded();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    animationFrameId = requestAnimationFrame(render);

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
      observer.disconnect();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("resize", handleResize);
      if (parent) {
        parent.removeEventListener("mousemove", handleMouseMove);
        parent.removeEventListener("mouseleave", handleMouseLeave);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none z-0 opacity-70 dark:opacity-85"
      aria-hidden="true"
    />
  );
}
