import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string, currency = "USD"): string {
  const numAmount = typeof amount === "string" ? parseFloat(amount) : amount;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).format(numAmount);
}

export function formatDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(d);
}

export function formatRelativeDate(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  const now = new Date();
  const diffInMs = now.getTime() - d.getTime();
  const diffInDays = Math.floor(diffInMs / (1000 * 60 * 60 * 24));

  if (diffInDays === 0) return "Today";
  if (diffInDays === 1) return "Yesterday";
  if (diffInDays < 7) return `${diffInDays} days ago`;
  if (diffInDays < 30) return `${Math.floor(diffInDays / 7)} weeks ago`;
  if (diffInDays < 365) return `${Math.floor(diffInDays / 30)} months ago`;
  return `${Math.floor(diffInDays / 365)} years ago`;
}

export function generateInviteToken(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function getInitials(name: string): string {
  return name
    .split(" ")
    .map((n) => n[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
}

export function calculateBalances(
  expenses: Array<{
    paidBy: string | null;
    amount: string;
    splits: Array<{ userId: string; amount: string }>;
  }>,
  settlements: Array<{
    payerId: string | null;
    payeeId: string | null;
    amount: string;
  }>
): Map<string, Map<string, number>> {
  // Map of userId -> Map of otherUserId -> amount owed (positive = they owe you)
  const balances = new Map<string, Map<string, number>>();

  const addBalance = (from: string, to: string, amount: number) => {
    if (!balances.has(from)) balances.set(from, new Map());
    if (!balances.has(to)) balances.set(to, new Map());

    const fromBalances = balances.get(from)!;
    const toBalances = balances.get(to)!;

    fromBalances.set(to, (fromBalances.get(to) || 0) + amount);
    toBalances.set(from, (toBalances.get(from) || 0) - amount);
  };

  // Process expenses
  for (const expense of expenses) {
    if (!expense.paidBy) continue;
    const payerId = expense.paidBy;

    for (const split of expense.splits) {
      if (split.userId === payerId) continue;
      addBalance(split.userId, payerId, parseFloat(split.amount));
    }
  }

  // Process settlements
  for (const settlement of settlements) {
    if (!settlement.payerId || !settlement.payeeId) continue;
    addBalance(settlement.payeeId, settlement.payerId, parseFloat(settlement.amount));
  }

  return balances;
}

export function simplifyDebts(
  balances: Map<string, Map<string, number>>
): Array<{ from: string; to: string; amount: number }> {
  // Calculate net balance for each user
  const netBalances = new Map<string, number>();

  for (const [userId, userBalances] of balances) {
    let net = 0;
    for (const amount of userBalances.values()) {
      net += amount;
    }
    netBalances.set(userId, net);
  }

  // Separate into creditors and debtors
  const creditors: Array<{ id: string; amount: number }> = [];
  const debtors: Array<{ id: string; amount: number }> = [];

  for (const [id, amount] of netBalances) {
    if (amount > 0.01) creditors.push({ id, amount });
    else if (amount < -0.01) debtors.push({ id, amount: -amount });
  }

  // Sort by amount (descending)
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  // Match debtors to creditors
  const transactions: Array<{ from: string; to: string; amount: number }> = [];

  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const amount = Math.min(debtor.amount, creditor.amount);

    if (amount > 0.01) {
      transactions.push({
        from: debtor.id,
        to: creditor.id,
        amount: Math.round(amount * 100) / 100,
      });
    }

    debtor.amount -= amount;
    creditor.amount -= amount;

    if (debtor.amount < 0.01) i++;
    if (creditor.amount < 0.01) j++;
  }

  return transactions;
}
