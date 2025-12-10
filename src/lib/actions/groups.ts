"use server";

import { z } from "zod";
import { db, groups, groupMembers, activities, groupInvitations } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { generateInviteToken } from "@/lib/utils";
import { eq, and, desc } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  sendEmail,
  getInvitationEmailHtml,
  getInvitationEmailText,
  APP_URL,
} from "@/lib/email";

const createGroupSchema = z.object({
  name: z.string().min(1, "Group name is required").max(255),
  description: z.string().max(1000).optional(),
});

const updateGroupSchema = z.object({
  groupId: z.string().uuid(),
  name: z.string().min(1, "Group name is required").max(255),
  description: z.string().max(1000).optional(),
  simplifyDebts: z.boolean().optional(),
});

const inviteMemberSchema = z.object({
  groupId: z.string().uuid(),
  email: z.string().email("Invalid email address"),
});

export type GroupState = {
  error?: string;
  success?: boolean;
  groupId?: string;
};

export async function createGroup(
  _prevState: GroupState,
  formData: FormData
): Promise<GroupState> {
  const user = await requireAuth();

  const rawData = {
    name: formData.get("name"),
    description: formData.get("description") || undefined,
  };

  const result = createGroupSchema.safeParse(rawData);

  if (!result.success) {
    return { error: result.error.errors[0].message };
  }

  const { name, description } = result.data;

  // Create group
  const [group] = await db
    .insert(groups)
    .values({
      name,
      description,
      createdBy: user.id,
    })
    .returning();

  // Add creator as admin member
  await db.insert(groupMembers).values({
    groupId: group.id,
    userId: user.id,
    role: "admin",
  });

  // Log activity
  await db.insert(activities).values({
    groupId: group.id,
    userId: user.id,
    type: "group_created",
    entityType: "group",
    entityId: group.id,
    metadata: JSON.stringify({ groupName: name }),
  });

  revalidatePath("/dashboard");
  redirect(`/groups/${group.id}`);
}

export async function updateGroup(
  _prevState: GroupState,
  formData: FormData
): Promise<GroupState> {
  const user = await requireAuth();

  const rawData = {
    groupId: formData.get("groupId"),
    name: formData.get("name"),
    description: formData.get("description") || undefined,
    simplifyDebts: formData.get("simplifyDebts") === "true",
  };

  const result = updateGroupSchema.safeParse(rawData);

  if (!result.success) {
    return { error: result.error.errors[0].message };
  }

  const { groupId, name, description, simplifyDebts } = result.data;

  // Verify user is admin of the group
  const membership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, groupId),
      eq(groupMembers.userId, user.id),
      eq(groupMembers.role, "admin")
    ),
  });

  if (!membership) {
    return { error: "You don't have permission to update this group" };
  }

  await db
    .update(groups)
    .set({
      name,
      description,
      simplifyDebts,
      updatedAt: new Date(),
    })
    .where(eq(groups.id, groupId));

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

export async function deleteGroup(groupId: string): Promise<GroupState> {
  const user = await requireAuth();

  // Verify user is admin of the group
  const membership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, groupId),
      eq(groupMembers.userId, user.id),
      eq(groupMembers.role, "admin")
    ),
  });

  if (!membership) {
    return { error: "You don't have permission to delete this group" };
  }

  await db.delete(groups).where(eq(groups.id, groupId));

  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function leaveGroup(groupId: string): Promise<GroupState> {
  const user = await requireAuth();

  // Check if user is in the group
  const membership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, groupId),
      eq(groupMembers.userId, user.id)
    ),
  });

  if (!membership) {
    return { error: "You're not a member of this group" };
  }

  // Don't allow the last admin to leave
  if (membership.role === "admin") {
    const adminCount = await db.query.groupMembers.findMany({
      where: and(eq(groupMembers.groupId, groupId), eq(groupMembers.role, "admin")),
    });

    if (adminCount.length === 1) {
      return { error: "You're the only admin. Please promote another member or delete the group." };
    }
  }

  await db
    .delete(groupMembers)
    .where(
      and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id))
    );

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "member_left",
    entityType: "group",
    entityId: groupId,
  });

  revalidatePath("/dashboard");
  redirect("/dashboard");
}

export async function inviteMember(
  _prevState: GroupState,
  formData: FormData
): Promise<GroupState> {
  const user = await requireAuth();

  const rawData = {
    groupId: formData.get("groupId"),
    email: formData.get("email"),
  };

  const result = inviteMemberSchema.safeParse(rawData);

  if (!result.success) {
    return { error: result.error.errors[0].message };
  }

  const { groupId, email } = result.data;

  // Verify user is member of the group
  const membership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, groupId),
      eq(groupMembers.userId, user.id)
    ),
  });

  if (!membership) {
    return { error: "You're not a member of this group" };
  }

  // Check for existing invitation
  const existingInvite = await db.query.groupInvitations.findFirst({
    where: and(
      eq(groupInvitations.groupId, groupId),
      eq(groupInvitations.email, email.toLowerCase())
    ),
  });

  if (existingInvite && !existingInvite.acceptedAt) {
    return { error: "An invitation has already been sent to this email" };
  }

  // Get group info for email
  const group = await db.query.groups.findFirst({
    where: eq(groups.id, groupId),
  });

  if (!group) {
    return { error: "Group not found" };
  }

  // Create invitation
  const token = generateInviteToken();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

  await db.insert(groupInvitations).values({
    groupId,
    email: email.toLowerCase(),
    invitedBy: user.id,
    token,
    expiresAt,
  });

  // Send invitation email
  const inviteLink = `${APP_URL}/invite/${token}`;
  await sendEmail({
    to: email.toLowerCase(),
    subject: `${user.name} invited you to join ${group.name} on Splitwise`,
    html: getInvitationEmailHtml({
      inviterName: user.name,
      groupName: group.name,
      inviteLink,
    }),
    text: getInvitationEmailText({
      inviterName: user.name,
      groupName: group.name,
      inviteLink,
    }),
  });

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

export async function acceptInvitation(token: string): Promise<GroupState> {
  const user = await requireAuth();

  const invitation = await db.query.groupInvitations.findFirst({
    where: eq(groupInvitations.token, token),
  });

  if (!invitation) {
    return { error: "Invalid invitation" };
  }

  if (invitation.acceptedAt) {
    return { error: "This invitation has already been used" };
  }

  if (new Date() > invitation.expiresAt) {
    return { error: "This invitation has expired" };
  }

  // Check if user is already a member
  const existingMembership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, invitation.groupId),
      eq(groupMembers.userId, user.id)
    ),
  });

  if (existingMembership) {
    return { error: "You're already a member of this group" };
  }

  // Add user to group
  await db.insert(groupMembers).values({
    groupId: invitation.groupId,
    userId: user.id,
    role: "member",
  });

  // Mark invitation as accepted
  await db
    .update(groupInvitations)
    .set({ acceptedAt: new Date() })
    .where(eq(groupInvitations.id, invitation.id));

  // Log activity
  await db.insert(activities).values({
    groupId: invitation.groupId,
    userId: user.id,
    type: "member_joined",
    entityType: "group",
    entityId: invitation.groupId,
  });

  revalidatePath("/dashboard");
  redirect(`/groups/${invitation.groupId}`);
}

export async function removeMember(
  groupId: string,
  memberId: string
): Promise<GroupState> {
  const user = await requireAuth();

  // Verify current user is admin
  const currentMembership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, groupId),
      eq(groupMembers.userId, user.id),
      eq(groupMembers.role, "admin")
    ),
  });

  if (!currentMembership) {
    return { error: "You don't have permission to remove members" };
  }

  // Can't remove yourself
  if (memberId === user.id) {
    return { error: "You can't remove yourself. Use 'Leave Group' instead." };
  }

  await db
    .delete(groupMembers)
    .where(
      and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, memberId))
    );

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "member_removed",
    entityType: "group",
    entityId: groupId,
    metadata: JSON.stringify({ removedUserId: memberId }),
  });

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

export async function getGroups() {
  const user = await requireAuth();

  const userGroups = await db.query.groupMembers.findMany({
    where: eq(groupMembers.userId, user.id),
    with: {
      group: {
        with: {
          members: {
            with: {
              user: true,
            },
          },
        },
      },
    },
    orderBy: desc(groupMembers.joinedAt),
  });

  return userGroups.map((m) => ({
    ...m.group,
    memberCount: m.group.members.length,
    role: m.role,
  }));
}

export async function getGroup(groupId: string) {
  const user = await requireAuth();

  // Verify user is member of the group
  const membership = await db.query.groupMembers.findFirst({
    where: and(
      eq(groupMembers.groupId, groupId),
      eq(groupMembers.userId, user.id)
    ),
  });

  if (!membership) {
    return null;
  }

  const group = await db.query.groups.findFirst({
    where: eq(groups.id, groupId),
    with: {
      members: {
        with: {
          user: true,
        },
      },
      expenses: {
        where: (expenses, { isNull }) => isNull(expenses.deletedAt),
        orderBy: (expenses, { desc }) => [desc(expenses.date)],
        with: {
          payer: true,
          splits: {
            with: {
              user: true,
            },
          },
        },
      },
      settlements: {
        orderBy: (settlements, { desc }) => [desc(settlements.settledAt)],
        with: {
          payer: true,
          payee: true,
        },
      },
    },
  });

  return group
    ? {
        ...group,
        currentUserRole: membership.role,
      }
    : null;
}
