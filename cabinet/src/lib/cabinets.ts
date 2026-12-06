import { api, session } from "./api";

export type Cabinet = { key: string; kind: "b2c" | "b2b"; title: string; subtitle?: string; workspace_id: string | null; role?: string; org_type?: string; status?: string };

/** Профессиональные кабинеты пользователя (личный кабинет риелтора и организации). */
export async function loadCabinets() {
  const d = await api<{ active: string; cabinets: Cabinet[] }>("/me/cabinets/", { personal: true });
  return d.cabinets.filter((c) => c.kind === "b2b" && c.workspace_id);
}

export async function chooseCabinet(c: Cabinet) {
  session.setWorkspace(c.workspace_id!);
  await api("/me/cabinets/", { method: "POST", body: { key: c.key }, personal: true }).catch(() => undefined);
}
