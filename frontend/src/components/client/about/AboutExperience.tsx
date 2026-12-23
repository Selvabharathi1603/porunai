"use client";

import React from "react";
import AboutHero from "./AboutHero";
import AboutStoryStack from "./AboutStoryStack";
import AboutWhyPorunai from "./AboutWhyPorunai";
import AboutVisionMission from "./AboutVisionMission";
import AboutLeadership from "./AboutLeadership";
import AboutLifeGallery from "./AboutLifeGallery";
import { AboutBundle, AboutMotionPreset, AboutSectionKey } from "@/types/aboutCms";

interface AboutExperienceProps {
  bundle: AboutBundle;
  isPreview?: boolean;
}

const DEFAULT_ORDER: Array<{ key: AboutSectionKey; isVisible: boolean }> = [
  { key: "hero", isVisible: true },
  { key: "story", isVisible: true },
  { key: "why_porunai", isVisible: true },
  { key: "vision_mission", isVisible: true },
  { key: "leadership", isVisible: true },
  { key: "life_gallery", isVisible: true },
];

export default function AboutExperience({
  bundle,
  isPreview = false,
}: AboutExperienceProps) {
  const { sections, stories, benefits, leaders, gallery } = bundle;
  const settings = sections.page_settings;
  const motionEnabled = settings?.motion?.pageMotionEnabled !== false;

  const presetFor = (raw?: AboutMotionPreset): AboutMotionPreset => {
    if (!motionEnabled) return "off";
    return raw || "standard";
  };

  const order =
    settings?.sectionOrder && settings.sectionOrder.length > 0
      ? settings.sectionOrder
      : DEFAULT_ORDER;

  const renderSection = (key: AboutSectionKey) => {
    switch (key) {
      case "hero":
        if (!sections.hero || sections.hero.isVisible === false) return null;
        return (
          <AboutHero
            key="hero"
            section={sections.hero}
            motionPreset={presetFor(settings?.motion?.heroPreset)}
            isPreview={isPreview}
          />
        );
      case "story":
        if (!sections.story || sections.story.isVisible === false || stories.length === 0) {
          return null;
        }
        return (
          <AboutStoryStack
            key="story"
            section={sections.story}
            stories={stories}
            motionPreset={presetFor(settings?.motion?.storyPreset)}
            isPreview={isPreview}
          />
        );
      case "why_porunai":
        if (!sections.why_porunai || sections.why_porunai.isVisible === false || benefits.length === 0) {
          return null;
        }
        return (
          <AboutWhyPorunai
            key="why_porunai"
            section={sections.why_porunai}
            benefits={benefits}
            motionPreset={presetFor(settings?.motion?.whyPreset)}
            isPreview={isPreview}
          />
        );
      case "vision_mission":
        if (!sections.vision_mission || sections.vision_mission.isVisible === false) {
          return null;
        }
        return (
          <AboutVisionMission
            key="vision_mission"
            section={sections.vision_mission}
            motionPreset={presetFor(settings?.motion?.visionPreset)}
          />
        );
      case "leadership":
        if (!sections.leadership || sections.leadership.isVisible === false || leaders.length === 0) {
          return null;
        }
        return (
          <AboutLeadership
            key="leadership"
            section={sections.leadership}
            leaders={leaders}
            motionPreset={presetFor(settings?.motion?.leadershipPreset)}
            isPreview={isPreview}
          />
        );
      case "life_gallery":
        if (!sections.life_gallery || sections.life_gallery.isVisible === false || gallery.length === 0) {
          return null;
        }
        return (
          <AboutLifeGallery
            key="life_gallery"
            section={sections.life_gallery}
            items={gallery}
            motionPreset={presetFor(settings?.motion?.galleryPreset)}
            isPreview={isPreview}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1B14] text-white flex flex-col">
      <main className="flex-1">
        {order.map((item) => (item.isVisible ? renderSection(item.key) : null))}
      </main>
    </div>
  );
}
