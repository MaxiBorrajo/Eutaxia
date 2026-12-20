import { AppError } from "../../../core/api/errors.ts";
import { PRIORITIES, type Priority } from "../types.ts";

const MAX_NAME_CHARS = 100;
const MAX_DESCRIPTION_CHARS = 1000;

export function cleanName(value: unknown, label: string): string {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) throw new AppError(`${label} is required.`, 400);
  if (name.length > MAX_NAME_CHARS) {
    throw new AppError(`${label} must be at most ${MAX_NAME_CHARS} characters.`, 400);
  }
  return name;
}

export function cleanDescription(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") throw new AppError("Description must be text.", 400);
  const description = value.trim();
  if (description.length > MAX_DESCRIPTION_CHARS) {
    throw new AppError(
      `Description must be at most ${MAX_DESCRIPTION_CHARS} characters.`,
      400,
    );
  }
  return description;
}

export function cleanPriority(value: unknown): Priority {
  if (!PRIORITIES.includes(value as Priority)) {
    throw new AppError("Priority must be 1 (high), 2 (medium) or 3 (low).", 400);
  }
  return value as Priority;
}
