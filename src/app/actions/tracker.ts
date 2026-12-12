"use server";

import {
  updateApplicationStatus,
  updateApplicationNotes,
  deleteApplication,
} from "@/lib/data";
import type { ApplicationStatus } from "@/lib/types";
import { revalidatePath } from "next/cache";

export async function updateStatusAction(
  id: string,
  status: ApplicationStatus
) {
  await updateApplicationStatus(id, status);
  revalidatePath("/");
  revalidatePath(`/applications/${id}`);
}

export async function updateNotesAction(id: string, notes: string) {
  await updateApplicationNotes(id, notes);
  revalidatePath(`/applications/${id}`);
}

export async function deleteApplicationAction(id: string) {
  await deleteApplication(id);
  revalidatePath("/");
}
