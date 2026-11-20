import { EventValidationError } from "../errors/app-error";

/**
 * Deny-list for fields that must never reach Discord. This runs on the raw
 * envelope data (before Zod strips unknown keys), so extra smuggled fields are
 * still caught.
 */
const SENSITIVE_KEY =
  /^(phone|phoneNumber|contactNumber|leadPhone|transcript|recording|recordingUrl|apiKey|apiSecret|secret|password|token|csv|csvContent|csvRows|rawFileUrl|fileUrl|cloudinaryUrl)$/i;
const PHONE_VALUE = /(?<!\d)(?:\+?91[\s-]?)?[6-9]\d{9}(?!\d)/;
const RAW_URL = /^https?:\/\//i;
const UUID_VALUE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function collectIssues(value: unknown, path: string, issues: string[]): void {
  if (typeof value === "string") {
    if (UUID_VALUE.test(value)) return;
    if (PHONE_VALUE.test(value)) issues.push(`${path}: possible customer phone number`);
    if (RAW_URL.test(value)) issues.push(`${path}: raw file/URL values are not allowed`);
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((item, index) => collectIssues(item, `${path}[${index}]`, issues));
    return;
  }

  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value)) {
      const childPath = path ? `${path}.${key}` : key;
      if (SENSITIVE_KEY.test(key)) {
        issues.push(`${childPath}: sensitive field name`);
      }
      collectIssues(child, childPath, issues);
    }
  }
}

export function assertNoSensitiveData(data: Record<string, unknown>): void {
  const issues: string[] = [];
  collectIssues(data, "", issues);

  if (issues.length > 0) {
    throw new EventValidationError(
      `Event data contains sensitive content: ${issues.join("; ")}`,
    );
  }
}
