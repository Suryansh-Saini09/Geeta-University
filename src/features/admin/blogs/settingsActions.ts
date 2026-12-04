"use server";

import { revalidatePath } from "next/cache";
import { assertPermission } from "@/server/auth/permissions";
import { requireAdminSession } from "@/server/auth/session";
import { CACHE_TAGS, invalidateCacheTag } from "@/server/cache/tags";
import { prisma } from "@/server/db/client";
import { sanitizeErrorMessage } from "@/lib/cms/errorSanitizer";
import { serverLogger } from "@/lib/security/logger";
import {
  executeUpdateBlogSettings,
  type BlogSettingsMutationResult,
} from "@/server/services/adminBlogSettings";
import type { BlogSettingsSaveInput } from "@/validations/blog";

export async function updateBlogSettingsAction(
  rawInput: BlogSettingsSaveInput
): Promise<BlogSettingsMutationResult> {
  try {
    const session = await requireAdminSession();
    assertPermission(session.user.role, "manageSettings");

    const result = await executeUpdateBlogSettings(
      prisma,
      session.user,
      rawInput
    );

    if (result.success) {
      invalidateCacheTag(
        CACHE_TAGS.blogSettings,
        CACHE_TAGS.blogPostsList,
        CACHE_TAGS.blogCategories
      );
      revalidatePath("/blog");
      revalidatePath("/admin/blogs/settings");
    }

    return result;
  } catch (error: unknown) {
    serverLogger.error("Failed to update blog settings", error, {
      module: "blogSettingsActions",
      action: "updateSettings",
    });
    return {
      success: false,
      error: sanitizeErrorMessage(error, "Could not update blog settings."),
    };
  }
}
