"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { SoapBubbleButton, SoapBubbleMaterial, type SoapBubbleButtonProps } from "./soap-bubble";

/**
 * Soap-bubble buttons (ReactDrops "Bubble UI", components/soap-bubble, ReactDrops Component License 1.0).
 * One shared material and backdrop for the whole site, so there is a single WebGL context. Light glass on
 * light pages and rainbow glass on dark pages, following prefers-color-scheme like the rest of the app.
 * Colours are deliberately toned down (low iridescence and oil coverage) at the owner's request: mostly neutral glass.
 * Without WebGL (or with reduced motion) the component falls back to its own CSS frosted look.
 * Not used on the map: map controls keep their own styling.
 */
const LIGHT = {
  glass: 0.95, iridescence: 0.25, filmScale: 4.85, oilOpacity: 1, oilCoverage: 0.5, oilEdge: 18, oilEdgeFade: 2.33,
  clearCenter: 0.57, thickness: 480, drainage: 0.35, swirl: 0.5, reflectivity: 1.3, refraction: 0.15, dispersion: 1, bevel: 14,
  // Lighting from the approved light example.
  windowLength: 1.3, windowMargin: 0.85, windowBend: 0.75, windowSize: 0.75, windowWidth: 0.8, windowGradient: 0.96,
  windowHead: 0.7, windowTail: 0.6, glintSize: 1.65, glintIntensity: 0, glintDistance: -0.45, glintHeight: 0.65,
  windowIntensity: 0.85, windowTwin: false, bottomShadeColor: "#ffffff",
};
const DARK = {
  glass: 0.95, iridescence: 0.6, filmScale: 4.85, oilOpacity: 1, oilCoverage: 0.5, oilEdge: 18, oilEdgeFade: 1,
  clearCenter: 0.73, thickness: 480, drainage: 0.35, swirl: 0.5, reflectivity: 1.3, refraction: 0.15, dispersion: 1, bevel: 14,
};

export function BubbleProvider({ children }: { children: ReactNode }) {
  const page = useRef<HTMLDivElement>(null);
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const q = matchMedia("(prefers-color-scheme: dark)");
    const read = () => setDark(q.matches);
    read();
    q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);
  return (
    <div ref={page} className="flex min-h-dvh flex-col bg-[var(--bg)] text-[var(--fg)]">
      <SoapBubbleMaterial backdrop={page} {...(dark ? DARK : LIGHT)}>
        {children}
      </SoapBubbleMaterial>
    </div>
  );
}

/** A bubble button at the app's text size: 16px (44px tall) on phones, 14px from `sm` up. */
export function BubbleButton({ className = "", ref, ...props }: SoapBubbleButtonProps & { ref?: Ref<HTMLButtonElement> }) {
  return <SoapBubbleButton {...props} ref={ref} className={`bubble-btn ${className}`.trim()} />;
}
