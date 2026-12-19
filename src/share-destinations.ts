import type { CategoryField, CircleCategory } from "./api";
import type { IncomingAttachment } from "./incoming-share";

type Candidate = Omit<IncomingAttachment, "file"> & { file: { size: number } };

export function fieldTakesAttachment(
  field: CategoryField,
  attachment: Candidate,
): boolean {
  if (field.kind !== "file" || field.hidden) return false;
  if (field.maxBytes !== null && attachment.file.size > field.maxBytes) return false;
  if (attachment.uploadKind === "video") return field.uploadKind === "video";
  if (attachment.uploadKind === "audio") return field.uploadKind === "audio" &&
    (!field.audioWays?.length || field.audioWays.includes("upload"));
  if (field.uploadKind !== "document") return false;
  // An empty list is the field saying "any of the three", which is what every
  // upload field written before the column existed reads as.
  return (
    field.fileTypes.length === 0 ||
    (attachment.fileType !== null && field.fileTypes.includes(attachment.fileType))
  );
}


// Songs have their own recording slot, separate from custom attachment fields.
export function destinations(categories: CircleCategory[], candidate: Candidate) {
  const visible = categories.filter(c => !c.hidden);
  const song = candidate.uploadKind === "audio"
    ? visible.find(c => c.itemType === "song") : undefined;
  // The built-in song form requires a primary recording or lyrics. A field alone cannot supply that recording.
  const fields = visible.filter(c => c !== song && c.fields.some(f => fieldTakesAttachment(f, candidate)));
  const overLimit = !fields.length && visible.some(c => c.fields.some(f =>
    fieldTakesAttachment(f, { ...candidate, file: { size: 0 } })));
  return { song, fields, overLimit };
}
