"use server";

import { z } from "zod";
import { db, settlements, groupMembers, activities, users, groups } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { eq, and } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { sendEmail, getSettlementNotificationHtml, APP_URL } from "@/lib/email";

const createSettlementSchema = z.object({
  groupId: z.string().uuid(),
  payerId: z.string().uuid(),
  payeeId: z.string().uuid(),
  amount: z.number().positive("Amount must be positive"),
  currency: z.string().length(3).default("USD"),
  notes: z.string().max(1000).optional(),
});

export type SettlementState = {
  error?: string;
  success?: boolean;
};

export async function createSettlement(
  data: z.infer<typeof createSettlementSchema>
): Promise<SettlementState> {
  const user = await requireAuth();

  const result = createSettlementSchema.safeParse(data);

  if (!result.success) {
    return { error: result.error.errors[0].message };
  }

  const { groupId, payerId, payeeId, amount, currency, notes } = result.data;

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

  // Verify payer and payee are different
  if (payerId === payeeId) {
    return { error: "Payer and payee must be different" };
  }

  // Create settlement
  const [settlement] = await db
    .insert(settlements)
    .values({
      groupId,
      payerId,
      payeeId,
      amount: amount.toString(),
      currency,
      notes,
    })
    .returning();

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "settlement_made",
    entityType: "settlement",
    entityId: settlement.id,
    metadata: JSON.stringify({
      payerId,
      payeeId,
      amount,
      currency,
    }),
  });

  // Send email notifications to both payer and payee
  const [payerInfo, payeeInfo, groupInfo] = await Promise.all([
    db.query.users.findFirst({ where: eq(users.id, payerId) }),
    db.query.users.findFirst({ where: eq(users.id, payeeId) }),
    db.query.groups.findFirst({ where: eq(groups.id, groupId) }),
  ]);

  if (payerInfo && payeeInfo && groupInfo) {
    const groupLink = `${APP_URL}/groups/${groupId}`;

    // Notify payee (they received money)
    sendEmail({
      to: payeeInfo.email,
      subject: `${payerInfo.name} paid you ${currency} ${amount.toFixed(2)} in ${groupInfo.name}`,
      html: getSettlementNotificationHtml({
        payerName: payerInfo.name,
        payeeName: payeeInfo.name,
        groupName: groupInfo.name,
        amount: amount.toFixed(2),
        currency,
        isYouPayer: false,
        groupLink,
      }),
    }).catch(console.error);

    // Notify payer (confirmation of payment)
    if (payerId !== user.id) {
      sendEmail({
        to: payerInfo.email,
        subject: `Payment recorded: ${currency} ${amount.toFixed(2)} to ${payeeInfo.name}`,
        html: getSettlementNotificationHtml({
          payerName: payerInfo.name,
          payeeName: payeeInfo.name,
          groupName: groupInfo.name,
          amount: amount.toFixed(2),
          currency,
          isYouPayer: true,
          groupLink,
        }),
      }).catch(console.error);
    }
  }

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

export async function deleteSettlement(
  settlementId: string,
  groupId: string
): Promise<SettlementState> {
  const user = await requireAuth();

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

  // Verify settlement exists
  const settlement = await db.query.settlements.findFirst({
    where: and(
      eq(settlements.id, settlementId),
      eq(settlements.groupId, groupId)
    ),
  });

  if (!settlement) {
    return { error: "Settlement not found" };
  }

  // Delete settlement
  await db.delete(settlements).where(eq(settlements.id, settlementId));

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "settlement_deleted",
    entityType: "settlement",
    entityId: settlementId,
  });

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}
