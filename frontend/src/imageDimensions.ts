import { createContext } from "react";
import type { EngineModule } from "./wasm";

export type Dimensions = { width: number; height: number };
export const ReportOriginalSize = createContext<(size: Dimensions) => void>(() => {});
export const LengthContext = createContext<{ size?: Dimensions; engine: EngineModule } | null>(null);
