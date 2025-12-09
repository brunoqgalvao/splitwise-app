import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { getGroup } from "@/lib/actions/groups";
import { signOut } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Wallet,
  LogOut,
  Settings,
  ArrowLeft,
  Plus,
  Users,
  Receipt,
  TrendingUp,
  TrendingDown,
  Minus,
} from "lucide-react";
import { getInitials, formatCurrency, formatRelativeDate, calculateBalances, simplifyDebts } from "@/lib/utils";
import { AddExpenseDialog } from "@/components/add-expense-dialog";
import { AddSettlementDialog } from "@/components/add-settlement-dialog";
import { InviteMemberDialog } from "@/components/invite-member-dialog";
import { GroupSettings } from "@/components/group-settings";

export default async function GroupPage({
  params,
}: {
  params: Promise<{ groupId: string }>;
}) {
  const { groupId } = await params;
  const user = await getCurrentUser();

  if (!user) {
    redirect("/auth?mode=signin");
  }

  const group = await getGroup(groupId);

  if (!group) {
    notFound();
  }

  // Calculate balances
  const balances = calculateBalances(
    group.expenses.map((e) => ({
      paidBy: e.paidBy,
      amount: e.amount,
      splits: e.splits.map((s) => ({ userId: s.userId, amount: s.amount })),
    })),
    group.settlements.map((s) => ({
      payerId: s.payerId,
      payeeId: s.payeeId,
      amount: s.amount,
    }))
  );

  const simplifiedDebts = group.simplifyDebts
    ? simplifyDebts(balances)
    : [];

  // Get current user's balance
  const userBalances = balances.get(user.id);
  let userOwes = 0;
  let userIsOwed = 0;

  if (userBalances) {
    for (const [, amount] of userBalances) {
      if (amount > 0) {
        userIsOwed += amount;
      } else {
        userOwes += Math.abs(amount);
      }
    }
  }

  const netBalance = userIsOwed - userOwes;

  // Get member lookup
  const memberMap = new Map(group.members.map((m) => [m.userId, m.user]));

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white border-b sticky top-0 z-10">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/dashboard">
              <Button variant="ghost" size="icon">
                <ArrowLeft className="h-5 w-5" />
              </Button>
            </Link>
            <Link href="/dashboard" className="flex items-center gap-2">
              <Wallet className="h-6 w-6 text-primary" />
              <span className="text-xl font-bold text-primary hidden sm:inline">Splitwise</span>
            </Link>
          </div>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="gap-2">
                <Avatar className="h-8 w-8">
                  <AvatarImage src={user.avatarUrl || undefined} />
                  <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline">{user.name}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem disabled>
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <form action={signOut}>
                <DropdownMenuItem asChild>
                  <button type="submit" className="w-full cursor-pointer">
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign Out
                  </button>
                </DropdownMenuItem>
              </form>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {/* Group Header */}
      <div className="bg-white border-b">
        <div className="container mx-auto px-4 py-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold">{group.name}</h1>
              {group.description && (
                <p className="text-muted-foreground mt-1">{group.description}</p>
              )}
            </div>
            <div className="flex items-center gap-2">
              <AddExpenseDialog groupId={groupId} members={group.members.map((m) => m.user)}>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Button>
              </AddExpenseDialog>
              <GroupSettings
                group={group}
                isAdmin={group.currentUserRole === "admin"}
              />
            </div>
          </div>

          {/* Balance Summary */}
          <div className="grid grid-cols-3 gap-4 mt-6">
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <TrendingUp className="h-4 w-4 text-green-600" />
                  You are owed
                </div>
                <p className="text-xl font-bold text-green-600">
                  {formatCurrency(userIsOwed)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <TrendingDown className="h-4 w-4 text-red-600" />
                  You owe
                </div>
                <p className="text-xl font-bold text-red-600">
                  {formatCurrency(userOwes)}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4">
                <div className="flex items-center gap-2 text-sm text-muted-foreground mb-1">
                  <Minus className="h-4 w-4" />
                  Net balance
                </div>
                <p
                  className={`text-xl font-bold ${
                    netBalance > 0
                      ? "text-green-600"
                      : netBalance < 0
                      ? "text-red-600"
                      : ""
                  }`}
                >
                  {netBalance >= 0 ? "+" : ""}
                  {formatCurrency(netBalance)}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <main className="container mx-auto px-4 py-6">
        <Tabs defaultValue="expenses" className="space-y-6">
          <TabsList>
            <TabsTrigger value="expenses" className="gap-2">
              <Receipt className="h-4 w-4" />
              Expenses
            </TabsTrigger>
            <TabsTrigger value="balances" className="gap-2">
              <TrendingUp className="h-4 w-4" />
              Balances
            </TabsTrigger>
            <TabsTrigger value="members" className="gap-2">
              <Users className="h-4 w-4" />
              Members
            </TabsTrigger>
          </TabsList>

          {/* Expenses Tab */}
          <TabsContent value="expenses" className="space-y-4">
            {group.expenses.length === 0 ? (
              <Card className="text-center py-12">
                <CardContent>
                  <Receipt className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-semibold mb-2">No expenses yet</h3>
                  <p className="text-muted-foreground mb-4">
                    Add your first expense to start tracking
                  </p>
                  <AddExpenseDialog groupId={groupId} members={group.members.map((m) => m.user)}>
                    <Button className="gap-2">
                      <Plus className="h-4 w-4" />
                      Add Expense
                    </Button>
                  </AddExpenseDialog>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-2">
                {group.expenses.map((expense) => (
                  <Card key={expense.id} className="hover:shadow-sm transition-shadow">
                    <CardContent className="py-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                            <Receipt className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">{expense.description}</p>
                            <p className="text-sm text-muted-foreground">
                              {expense.payer?.name || "Unknown"} paid{" "}
                              {formatCurrency(expense.amount, expense.currency)}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="font-bold">{formatCurrency(expense.amount, expense.currency)}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatRelativeDate(expense.date)}
                          </p>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}

            {/* Settlements */}
            {group.settlements.length > 0 && (
              <>
                <Separator className="my-6" />
                <h3 className="text-lg font-semibold mb-4">Settlements</h3>
                <div className="space-y-2">
                  {group.settlements.map((settlement) => (
                    <Card key={settlement.id} className="bg-green-50 border-green-200">
                      <CardContent className="py-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-4">
                            <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center">
                              <TrendingUp className="h-5 w-5 text-green-600" />
                            </div>
                            <div>
                              <p className="font-medium">
                                {settlement.payer?.name || "Unknown"} paid{" "}
                                {settlement.payee?.name || "Unknown"}
                              </p>
                              {settlement.notes && (
                                <p className="text-sm text-muted-foreground">
                                  {settlement.notes}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="text-right">
                            <p className="font-bold text-green-600">
                              {formatCurrency(settlement.amount, settlement.currency)}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {formatRelativeDate(settlement.settledAt)}
                            </p>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </>
            )}
          </TabsContent>

          {/* Balances Tab */}
          <TabsContent value="balances" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle>Settle Up</CardTitle>
                <CardDescription>
                  {group.simplifyDebts
                    ? "Simplified debts to minimize the number of payments"
                    : "All individual balances between members"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {simplifiedDebts.length === 0 ? (
                  <p className="text-center text-muted-foreground py-8">
                    Everyone is settled up!
                  </p>
                ) : (
                  <div className="space-y-4">
                    {simplifiedDebts.map((debt, idx) => {
                      const from = memberMap.get(debt.from);
                      const to = memberMap.get(debt.to);
                      return (
                        <div
                          key={idx}
                          className="flex items-center justify-between p-4 rounded-lg bg-gray-50"
                        >
                          <div className="flex items-center gap-3">
                            <Avatar className="h-10 w-10">
                              <AvatarFallback>
                                {from ? getInitials(from.name) : "?"}
                              </AvatarFallback>
                            </Avatar>
                            <div>
                              <p className="font-medium">{from?.name || "Unknown"}</p>
                              <p className="text-sm text-muted-foreground">
                                owes {to?.name || "Unknown"}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <p className="font-bold text-lg">
                              {formatCurrency(debt.amount)}
                            </p>
                            <AddSettlementDialog
                              groupId={groupId}
                              members={group.members.map((m) => m.user)}
                              defaultPayerId={debt.from}
                              defaultPayeeId={debt.to}
                              defaultAmount={debt.amount}
                            >
                              <Button size="sm">Settle</Button>
                            </AddSettlementDialog>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Members Tab */}
          <TabsContent value="members" className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">
                {group.members.length} Member{group.members.length !== 1 ? "s" : ""}
              </h3>
              <InviteMemberDialog groupId={groupId}>
                <Button variant="outline" className="gap-2">
                  <Plus className="h-4 w-4" />
                  Invite Member
                </Button>
              </InviteMemberDialog>
            </div>
            <div className="space-y-2">
              {group.members.map((member) => (
                <Card key={member.id}>
                  <CardContent className="py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <Avatar>
                          <AvatarImage src={member.user.avatarUrl || undefined} />
                          <AvatarFallback>
                            {getInitials(member.user.name)}
                          </AvatarFallback>
                        </Avatar>
                        <div>
                          <p className="font-medium">
                            {member.user.name}
                            {member.userId === user.id && (
                              <span className="ml-2 text-xs text-muted-foreground">
                                (you)
                              </span>
                            )}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {member.user.email}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {member.role === "admin" && (
                          <span className="text-xs bg-primary/10 text-primary px-2 py-1 rounded">
                            Admin
                          </span>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </main>
    </div>
  );
}
