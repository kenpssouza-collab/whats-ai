import { copywriter } from "./specialists/copywriter";
import { diretorArte } from "./specialists/diretor-arte";
import { estrategista } from "./specialists/estrategista";
import { tendencias } from "./specialists/tendencias";
import type { AgentDefinition, AgentId } from "./types";

export const AGENTS: Record<AgentId, AgentDefinition> = {
  estrategista,
  tendencias,
  copywriter,
  "diretor-arte": diretorArte,
};

export const AGENT_LIST: AgentDefinition[] = Object.values(AGENTS);
