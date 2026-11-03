// Профиль из /v1/me для экранов за входом; AppLayout кладёт его, когда он загружен.
import { createContext, useContext } from "react";
import type { Me } from "@/api/adapter";

export const MeContext = createContext<Me | null>(null);

export function useMe(): Me {
  const me = useContext(MeContext);
  if (me === null) throw new Error("useMe — только внутри AppLayout");
  return me;
}
