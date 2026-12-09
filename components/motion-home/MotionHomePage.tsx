"use client";

import React from "react";
import dynamic from "next/dynamic";
import { OpenAIAstraHero } from "./OpenAIAstraHero";

const CategoryMotionExplorer = dynamic(
  () => import("./CategoryMotionExplorer").then((m) => m.CategoryMotionExplorer),
  { ssr: true }
);
const ProjectEngineeringSection = dynamic(
  () => import("./ProjectEngineeringSection").then((m) => m.ProjectEngineeringSection),
  { ssr: true }
);
const MarketingStrategySection = dynamic(
  () => import("./MarketingStrategySection").then((m) => m.MarketingStrategySection),
  { ssr: true }
);

export function MotionHomePage() {
  return (
    <div className="w-full flex flex-col bg-black">
      {/* GoRobo Cosmic 3D Spiral Galaxy, Cinematic Player & Hardware Sourcing Architecture */}
      <OpenAIAstraHero />

      {/* Interactive Hardware Subsystems Explorer */}
      <CategoryMotionExplorer />

      {/* Interactive Engineering Project Lab: Drones, Autonomous Rovers & 3D Prototyping */}
      <ProjectEngineeringSection />

      {/* 4-Pillar Strategic Hardware Sourcing Showcase */}
      <MarketingStrategySection />
    </div>
  );
}
