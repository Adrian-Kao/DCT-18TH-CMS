import { z } from "zod";
import { documentSchema } from "./content";
import { emailSchema, newPasswordSchema } from "./email-policy";

const workId = z.uuid();
const versionId = z.uuid();
const revision = z.number().int().nonnegative();
export const workCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("save"),
    workId,
    revision,
    document: documentSchema,
  }),
  z.object({ action: z.literal("submit"), workId, revision }),
  z.object({ action: z.literal("withdraw"), workId, versionId }),
  z.object({
    action: z.literal("review"),
    workId,
    versionId,
    decision: z.enum(["approved", "rejected"]),
    comment: z.string().max(3000).optional(),
  }),
  z.object({ action: z.literal("publish"), workId, versionId }),
  z.object({ action: z.literal("unpublish"), workId }),
]);
export const assetCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("reserve"),
    groupId: z.uuid(),
    name: z.string().min(1).max(200),
    bytes: z.number().int().min(1).max(10485760),
    mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
  }),
  z.object({ action: z.literal("complete"), assetId: z.uuid() }),
  z.object({ action: z.literal("delete"), assetId: z.uuid() }),
]);
export const manageCommandSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    email: emailSchema,
    password: newPasswordSchema,
    displayName: z.string().min(1).max(100),
    groupId: z.uuid(),
    role: z.enum(["member", "leader"]),
  }),
  z.object({
    action: z.literal("group"),
    name: z.string().min(1).max(100),
    code: z.string().min(1).max(30),
    slug: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/),
    title: z.string().max(120),
  }),
  z.object({
    action: z.literal("assign"),
    email: emailSchema,
    displayName: z.string().min(1).max(100),
    groupId: z.uuid(),
    role: z.enum(["member", "leader"]),
  }),
  z.object({
    action: z.literal("account"),
    userId: z.uuid(),
    displayName: z.string().max(100),
    active: z.boolean(),
    groupId: z.union([z.uuid(), z.literal("")]),
    role: z.enum(["member", "leader"]),
  }),
]);
export const assetSchema = z.object({
  id: z.uuid(),
  group_id: z.uuid(),
  name: z.string(),
  path: z.string(),
  preview_path: z.string().nullable(),
  status: z.string(),
  bytes: z.number(),
  width: z.number().nullable(),
  height: z.number().nullable(),
  created_at: z.string(),
  created_by: z.uuid().nullable().optional(),
  url: z.string().optional(),
});
export const draftSchema = z.object({
  work_id: z.uuid(),
  document: documentSchema,
  revision,
  updated_at: z.string(),
  updated_by: z.uuid().nullable(),
});
export const publishResultSchema = z.object({
  apiUrl: z.string(),
  frontendUrl: z.string().nullable(),
  versionId,
  alreadyPublished: z.boolean().optional(),
});
