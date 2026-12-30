"use client";

import React from "react";
import Link from "next/link";
import { BrainCircuit, Search, ShieldCheck, Truck } from "lucide-react";

const WHAT_IT_DOES = [
  {
    icon: Search,
    title: "Search by need",
    text: "Describe what the part has to do. The search looks through the whole catalogue, not only part names.",
  },
  {
    icon: BrainCircuit,
    title: "Parts list from an idea",
    text: "The estimator turns a description of your robot into a list of parts with an estimated cost.",
  },
  {
    icon: ShieldCheck,
    title: "Voltage and pin checks",
    text: "The project simulator points out voltage and wiring problems before you connect anything.",
  },
  {
    icon: Truck,
    title: "Delivery in Chennai and all India",
    text: "Buzz Delivery by two-wheeler inside Chennai, and courier delivery to the rest of the country.",
  },
];

export function AstraResearchUpdateSection() {
  const scrollToCatalog = () => {
    const el = document.getElementById("catalog-section");
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section className="relative overflow-hidden py-16 text-white">
      <div className="relative mx-auto max-w-4xl bg-black px-4 sm:px-6">
        {/* OpenAI-Style Italic Updates List */}
        <div className="space-y-6 text-sm sm:text-base text-white/90">
          <div className="border-t border-white/15 pt-6">
            <p className="italic">
              <strong className="font-semibold not-italic">Catalogue:</strong>{" "}
              Boards, sensors, motors, drone parts and tools, all in one searchable list.{" "}
              <button
                onClick={scrollToCatalog}
                className="underline underline-offset-4 hover:text-cyan-400 cursor-pointer"
              >
                Explore catalog.
              </button>
            </p>
          </div>

          <div className="border-t border-white/15 pt-6">
            <p className="italic">
              <strong className="font-semibold not-italic">Estimator:</strong>{" "}
              Describe the robot you want to build, and the AI estimator drafts its parts list.{" "}
              <Link
                href="/estimate"
                className="underline underline-offset-4 hover:text-cyan-400 cursor-pointer"
              >
                Launch AI Estimator.
              </Link>
            </p>
          </div>

          <div className="border-t border-white/15 pt-6 pb-2">
            <p className="text-xl sm:text-2xl font-semibold leading-relaxed text-white">
              Go RoBo helps you find the right parts for the robot you want to build.
            </p>
          </div>
        </div>

        {/* Narrative Statement */}
        <div className="mt-8 space-y-6 text-base sm:text-lg text-white/80 leading-relaxed font-normal">
          <p>
            Finding parts is often the slowest step of a robotics project: long part numbers, pinouts to compare, and one missing piece that holds up the whole build.
          </p>

          <p>
            You do not need to know a code like <code>TB6612FNG</code> or <code>ESP32-S3</code>. Say what your robot has to do, and Go RoBo shows the parts that fit, with their price and stock from our catalogue.
          </p>
        </div>

        <div className="mt-14 rounded-3xl border border-white/15 bg-white/[0.03] p-6 sm:p-8 backdrop-blur-xl">
          <div className="border-b border-white/10 pb-4 mb-6">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-cyan-400">
              What it does
            </span>
            <h3 className="text-lg sm:text-xl font-bold text-white mt-1">
              From an idea to the parts on your desk
            </h3>
          </div>

          <ul className="grid gap-6 sm:grid-cols-2">
            {WHAT_IT_DOES.map(({ icon: Icon, title, text }) => (
              <li key={title} className="flex gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                  <Icon className="size-5" aria-hidden="true" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-white">{title}</span>
                  <span className="mt-1 block text-sm leading-relaxed text-white/70">{text}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
