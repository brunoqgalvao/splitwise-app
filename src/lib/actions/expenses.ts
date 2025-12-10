"use server";

import { z } from "zod";
import { db, expenses, expenseSplits, groupMembers, activities, users, groups } from "@/lib/db";
import { requireAuth } from "@/lib/auth";
import { eq, and, inArray } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { sendEmail, getExpenseNotificationHtml, APP_URL } from "@/lib/email";

const createExpenseSchema = z.object({
  groupId: z.string().uuid(),
  description: z.string().min(1, "Description is required").max(500),
  amount: z.number().positive("Amount must be positive"),
  currency: z.string().length(3).default("USD"),
  category: z.enum([
    "food",
    "transport",
    "accommodation",
    "entertainment",
    "shopping",
    "utilities",
    "healthcare",
    "travel",
    "other",
  ]).default("other"),
  splitType: z.enum(["equal", "exact", "percentage", "shares"]).default("equal"),
  date: z.string(),
  notes: z.string().max(1000).optional(),
  paidBy: z.string().uuid(),
  splits: z.array(
    z.object({
      userId: z.string().uuid(),
      amount: z.number().optional(),
      shares: z.number().optional(),
      percentage: z.number().optional(),
    })
  ),
});

const updateExpenseSchema = createExpenseSchema.extend({
  expenseId: z.string().uuid(),
});

export type ExpenseState = {
  error?: string;
  success?: boolean;
};

export async function createExpense(data: z.infer<typeof createExpenseSchema>): Promise<ExpenseState> {
  const user = await requireAuth();

  const result = createExpenseSchema.safeParse(data);

  if (!result.success) {
    return { error: result.error.errors[0].message };
  }

  const { groupId, description, amount, currency, category, splitType, date, notes, paidBy, splits } =
    result.data;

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

  // Calculate split amounts based on split type
  const calculatedSplits = calculateSplits(splitType, amount, splits);

  // Validate total equals expense amount
  const totalSplit = calculatedSplits.reduce((sum, s) => sum + s.amount, 0);
  if (Math.abs(totalSplit - amount) > 0.01) {
    return { error: "Split amounts must equal the total expense" };
  }

  // Create expense
  const [expense] = await db
    .insert(expenses)
    .values({
      groupId,
      description,
      amount: amount.toString(),
      currency,
      category,
      splitType,
      date: new Date(date),
      notes,
      paidBy,
    })
    .returning();

  // Create splits
  await db.insert(expenseSplits).values(
    calculatedSplits.map((split) => ({
      expenseId: expense.id,
      userId: split.userId,
      amount: split.amount.toString(),
      shares: split.shares,
      percentage: split.percentage?.toString(),
      isPayer: split.userId === paidBy,
    }))
  );

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "expense_added",
    entityType: "expense",
    entityId: expense.id,
    metadata: JSON.stringify({
      description,
      amount,
      currency,
    }),
  });

  // Send email notifications to members who owe money (excluding the payer)
  const memberIds = calculatedSplits
    .filter((s) => s.userId !== paidBy)
    .map((s) => s.userId);

  if (memberIds.length > 0) {
    // Get payer info and group info
    const [payerInfo, groupInfo, membersToNotify] = await Promise.all([
      db.query.users.findFirst({ where: eq(users.id, paidBy) }),
      db.query.groups.findFirst({ where: eq(groups.id, groupId) }),
      db.query.users.findMany({ where: inArray(users.id, memberIds) }),
    ]);

    if (payerInfo && groupInfo) {
      const groupLink = `${APP_URL}/groups/${groupId}`;

      // Send emails in parallel (don't await, fire and forget)
      for (const member of membersToNotify) {
        const memberSplit = calculatedSplits.find((s) => s.userId === member.id);
        if (memberSplit) {
          sendEmail({
            to: member.email,
            subject: `New expense in ${groupInfo.name}: ${description}`,
            html: getExpenseNotificationHtml({
              payerName: payerInfo.name,
              groupName: groupInfo.name,
              description,
              amount: amount.toFixed(2),
              currency,
              yourShare: memberSplit.amount.toFixed(2),
              groupLink,
            }),
          }).catch(console.error);
        }
      }
    }
  }

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

export async function updateExpense(
  data: z.infer<typeof updateExpenseSchema>
): Promise<ExpenseState> {
  const user = await requireAuth();

  const result = updateExpenseSchema.safeParse(data);

  if (!result.success) {
    return { error: result.error.errors[0].message };
  }

  const {
    expenseId,
    groupId,
    description,
    amount,
    currency,
    category,
    splitType,
    date,
    notes,
    paidBy,
    splits,
  } = result.data;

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

  // Verify expense exists and belongs to the group
  const existingExpense = await db.query.expenses.findFirst({
    where: and(eq(expenses.id, expenseId), eq(expenses.groupId, groupId)),
  });

  if (!existingExpense) {
    return { error: "Expense not found" };
  }

  // Calculate split amounts
  const calculatedSplits = calculateSplits(splitType, amount, splits);

  // Update expense
  await db
    .update(expenses)
    .set({
      description,
      amount: amount.toString(),
      currency,
      category,
      splitType,
      date: new Date(date),
      notes,
      paidBy,
      updatedAt: new Date(),
    })
    .where(eq(expenses.id, expenseId));

  // Delete old splits and create new ones
  await db.delete(expenseSplits).where(eq(expenseSplits.expenseId, expenseId));

  await db.insert(expenseSplits).values(
    calculatedSplits.map((split) => ({
      expenseId,
      userId: split.userId,
      amount: split.amount.toString(),
      shares: split.shares,
      percentage: split.percentage?.toString(),
      isPayer: split.userId === paidBy,
    }))
  );

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "expense_updated",
    entityType: "expense",
    entityId: expenseId,
    metadata: JSON.stringify({
      description,
      amount,
      currency,
    }),
  });

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

export async function deleteExpense(
  expenseId: string,
  groupId: string
): Promise<ExpenseState> {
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

  // Soft delete
  await db
    .update(expenses)
    .set({ deletedAt: new Date() })
    .where(eq(expenses.id, expenseId));

  // Log activity
  await db.insert(activities).values({
    groupId,
    userId: user.id,
    type: "expense_deleted",
    entityType: "expense",
    entityId: expenseId,
  });

  revalidatePath(`/groups/${groupId}`);
  return { success: true };
}

function calculateSplits(
  splitType: string,
  totalAmount: number,
  splits: Array<{
    userId: string;
    amount?: number;
    shares?: number;
    percentage?: number;
  }>
): Array<{
  userId: string;
  amount: number;
  shares?: number;
  percentage?: number;
}> {
  switch (splitType) {
    case "equal": {
      const perPerson = totalAmount / splits.length;
      return splits.map((s) => ({
        userId: s.userId,
        amount: Math.round(perPerson * 100) / 100,
      }));
    }

    case "exact": {
      return splits.map((s) => ({
        userId: s.userId,
        amount: s.amount || 0,
      }));
    }

    case "percentage": {
      return splits.map((s) => ({
        userId: s.userId,
        amount: Math.round((totalAmount * (s.percentage || 0)) / 100 * 100) / 100,
        percentage: s.percentage,
      }));
    }

    case "shares": {
      const totalShares = splits.reduce((sum, s) => sum + (s.shares || 0), 0);
      return splits.map((s) => ({
        userId: s.userId,
        amount:
          Math.round(
            (totalAmount * (s.shares || 0)) / totalShares * 100
          ) / 100,
        shares: s.shares,
      }));
    }

    default:
      return splits.map((s) => ({
        userId: s.userId,
        amount: totalAmount / splits.length,
      }));
  }
}
