"use client";

import React, { useRef, useState, useCallback } from "react";

interface AstraTiltCardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  glowColor?: "emerald" | "cyan" | "violet" | "amber" | "sky";
  maxTilt?: number;
}

export function AstraTiltCard({
  children,
  className = "",
  onClick,
  glowColor = "emerald",
  maxTilt = 8,
}: AstraTiltCardProps) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});
  const [spotlightPos, setSpotlightPos] = useState({ x: 0, y: 0, opacity: 0 });

  const getGlowRgba = () => {
    switch (glowColor) {
      case "cyan":
        return "rgba(6, 182, 212, 0.18)";
      case "violet":
        return "rgba(139, 92, 246, 0.18)";
      case "amber":
        return "rgba(245, 158, 11, 0.18)";
      case "sky":
        return "rgba(14, 165, 233, 0.18)";
      case "emerald":
      default:
        return "rgba(16, 185, 129, 0.18)";
    }
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      const centerX = rect.width / 2;
      const centerY = rect.height / 2;

      const rotateX = ((y - centerY) / centerY) * -maxTilt;
      const rotateY = ((x - centerX) / centerX) * maxTilt;

      setStyle({
        transform: `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(6px)`,
        transition: "transform 0.1s ease-out",
      });

      setSpotlightPos({ x, y, opacity: 1 });
    },
    [maxTilt]
  );

  const handleMouseLeave = useCallback(() => {
    setStyle({
      transform: "perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px)",
      transition: "transform 0.5s cubic-bezier(0.16, 1, 0.3, 1)",
    });
    setSpotlightPos((prev) => ({ ...prev, opacity: 0 }));
  }, []);

  return (
    <div
      ref={cardRef}
      onClick={onClick}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={style}
      className={`relative overflow-hidden transition-shadow duration-300 will-change-transform ${className}`}
    >
      {/* Specular Mouse Spotlight Highlight */}
      <div
        className="pointer-events-none absolute -inset-px transition-opacity duration-300 z-10"
        style={{
          opacity: spotlightPos.opacity,
          background: `radial-gradient(420px circle at ${spotlightPos.x}px ${spotlightPos.y}px, ${getGlowRgba()}, transparent 80%)`,
        }}
        aria-hidden="true"
      />
      {children}
    </div>
  );
}
