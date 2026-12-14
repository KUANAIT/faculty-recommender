import type { HttpClient } from "./httpClient";
import { normalizeInteraction } from "./normalizers";
import type { IInteractionsService } from "./serviceContracts";
import type { Interaction, InteractionRequest } from "@/shared/types";

export function createInteractionsService(client: HttpClient): IInteractionsService {
  return {
    async record(data: InteractionRequest): Promise<Interaction> {
      const res = await client.request<any>("/api/interactions", {
        method: "POST",
        body: JSON.stringify(data),
      });
      return {
        ...normalizeInteraction(res.interaction || res),
        message: res.message as string | undefined,
        kpiChanges: res.kpiChanges as
          | Array<{ kpi: string; before: number; after: number }>
          | undefined,
      };
    },
  };
}
