"use server";

import { requirePageEdit, requirePageManager } from "@/lib/require-access";
import { listTrash, purgeTrash, restoreTrash, type TrashRecord } from "@/lib/trash";

const PAGE = "Trash";

export async function getTrashRecords(): Promise<TrashRecord[]> {
  return listTrash();
}

export async function restoreTrashRecord(id: string): Promise<void> {
  await requirePageEdit(PAGE);
  await restoreTrash(id);
}

export async function purgeTrashRecord(id: string): Promise<void> {
  await requirePageManager(PAGE);
  await purgeTrash(id);
}
