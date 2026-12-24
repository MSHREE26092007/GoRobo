"use client";

import React from "react";
import dynamic from "next/dynamic";
import { HomeExperience } from "@/components/3d/HomeExperience";
import { SideLifts } from "@/components/3d/SideLifts";
import { FinalCallToAction } from "@/components/3d/FinalCallToAction";
import type { Product } from "@/lib/products";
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

export function MotionHomePage({ onOpenProduct }: { onOpenProduct: (product: Product) => void }) {
  return (
    <div className="w-full flex flex-col bg-black">
      {/* 3D robotics experience: hero, assembly sequence, showcase, lab and simulator preview */}
      <HomeExperience onOpenProduct={onOpenProduct} />

      {/* Hardware scanner, research matrix and connected stack builder */}
      <SideLifts>
        <OpenAIAstraHero showHeroStage={false} />
      </SideLifts>

      {/* Interactive Hardware Subsystems Explorer */}
      <CategoryMotionExplorer />

      {/* Interactive Engineering Project Lab: Drones, Autonomous Rovers & 3D Prototyping */}
      <ProjectEngineeringSection />

      {/* 4-Pillar Strategic Hardware Sourcing Showcase */}
      <MarketingStrategySection />

      {/* Closing 3D scene, directly above the catalogue */}
      <FinalCallToAction />
    </div>
  );
}
