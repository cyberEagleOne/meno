import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { setAppSetting } from "./db";

export type TourPhase = "idle" | "home" | "progress";

interface TourContextValue {
  phase: TourPhase;
  startTour: () => void;
  goToProgressPhase: () => void;
  finishTour: () => void;
}

const TourContext = createContext<TourContextValue | null>(null);

export function TourProvider({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<TourPhase>("idle");

  const startTour = useCallback(() => {
    setPhase("home");
  }, []);

  const goToProgressPhase = useCallback(() => {
    setPhase("progress");
  }, []);

  const finishTour = useCallback(() => {
    setPhase("idle");
    setAppSetting("meno_tour_completed", "1").catch(() => {});
  }, []);

  const value = useMemo<TourContextValue>(
    () => ({ phase, startTour, goToProgressPhase, finishTour }),
    [phase, startTour, goToProgressPhase, finishTour],
  );

  return <TourContext.Provider value={value}>{children}</TourContext.Provider>;
}

export function useOptionalTour(): TourContextValue | null {
  return useContext(TourContext);
}
