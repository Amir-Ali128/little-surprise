"use client";
import { createContext, useContext } from "react";

/** When true (prefers-reduced-motion / calm mode), transitions snap instead of easing. */
export const ReducedCtx = createContext(false);
export const useReduced = () => useContext(ReducedCtx);
/** Easing factor helper: instant when reduced. */
export const ease = (reduced: boolean, dt: number, speed: number) => (reduced ? 1 : Math.min(1, dt * speed));
