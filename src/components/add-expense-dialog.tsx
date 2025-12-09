"use client";

import { useState, useTransition } from "react";
import { createExpense } from "@/lib/actions/expenses";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import type { User } from "@/lib/db";

interface AddExpenseDialogProps {
  children: React.ReactNode;
  groupId: string;
  members: Array<Pick<User, "id" | "name" | "email">>;
}

const CATEGORIES = [
  { value: "food", label: "Food & Drink" },
  { value: "transport", label: "Transport" },
  { value: "accommodation", label: "Accommodation" },
  { value: "entertainment", label: "Entertainment" },
  { value: "shopping", label: "Shopping" },
  { value: "utilities", label: "Utilities" },
  { value: "healthcare", label: "Healthcare" },
  { value: "travel", label: "Travel" },
  { value: "other", label: "Other" },
];

const SPLIT_TYPES = [
  { value: "equal", label: "Split Equally" },
  { value: "exact", label: "Exact Amounts" },
  { value: "percentage", label: "By Percentage" },
  { value: "shares", label: "By Shares" },
];

export function AddExpenseDialog({
  children,
  groupId,
  members,
}: AddExpenseDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [paidBy, setPaidBy] = useState(members[0]?.id || "");
  const [category, setCategory] = useState("other");
  const [splitType, setSplitType] = useState("equal");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [selectedMembers, setSelectedMembers] = useState<string[]>(
    members.map((m) => m.id)
  );
  const [customSplits, setCustomSplits] = useState<
    Record<string, { amount?: number; percentage?: number; shares?: number }>
  >({});

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!description || !amount || !paidBy || selectedMembers.length === 0) {
      setError("Please fill in all required fields");
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid amount");
      return;
    }

    // Build splits based on split type
    const splits = selectedMembers.map((userId) => {
      const custom = customSplits[userId] || {};
      return {
        userId,
        amount: custom.amount,
        percentage: custom.percentage,
        shares: custom.shares || 1,
      };
    });

    // Validate custom splits
    if (splitType === "exact") {
      const total = splits.reduce((sum, s) => sum + (s.amount || 0), 0);
      if (Math.abs(total - parsedAmount) > 0.01) {
        setError(`Split amounts must equal ${parsedAmount}. Current total: ${total.toFixed(2)}`);
        return;
      }
    }

    if (splitType === "percentage") {
      const total = splits.reduce((sum, s) => sum + (s.percentage || 0), 0);
      if (Math.abs(total - 100) > 0.01) {
        setError(`Percentages must total 100%. Current total: ${total.toFixed(1)}%`);
        return;
      }
    }

    startTransition(async () => {
      const result = await createExpense({
        groupId,
        description,
        amount: parsedAmount,
        currency: "USD",
        category: category as "food" | "transport" | "accommodation" | "entertainment" | "shopping" | "utilities" | "healthcare" | "travel" | "other",
        splitType: splitType as "equal" | "exact" | "percentage" | "shares",
        date,
        paidBy,
        splits,
      });

      if (result.error) {
        setError(result.error);
      } else {
        setOpen(false);
        resetForm();
      }
    });
  };

  const resetForm = () => {
    setDescription("");
    setAmount("");
    setPaidBy(members[0]?.id || "");
    setCategory("other");
    setSplitType("equal");
    setDate(new Date().toISOString().split("T")[0]);
    setSelectedMembers(members.map((m) => m.id));
    setCustomSplits({});
    setError(null);
  };

  const toggleMember = (memberId: string) => {
    setSelectedMembers((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      setOpen(isOpen);
      if (!isOpen) resetForm();
    }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add Expense</DialogTitle>
          <DialogDescription>
            Add a new expense to split with the group
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="description">Description</Label>
            <Input
              id="description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Dinner, Groceries, etc."
              required
              disabled={pending}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="amount">Amount</Label>
              <Input
                id="amount"
                type="number"
                step="0.01"
                min="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                required
                disabled={pending}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="date">Date</Label>
              <Input
                id="date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={pending}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="paidBy">Paid by</Label>
            <Select value={paidBy} onValueChange={setPaidBy} disabled={pending}>
              <SelectTrigger>
                <SelectValue placeholder="Select who paid" />
              </SelectTrigger>
              <SelectContent>
                {members.map((member) => (
                  <SelectItem key={member.id} value={member.id}>
                    {member.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="category">Category</Label>
            <Select value={category} onValueChange={setCategory} disabled={pending}>
              <SelectTrigger>
                <SelectValue placeholder="Select category" />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="splitType">Split type</Label>
            <Select value={splitType} onValueChange={setSplitType} disabled={pending}>
              <SelectTrigger>
                <SelectValue placeholder="Select split type" />
              </SelectTrigger>
              <SelectContent>
                {SPLIT_TYPES.map((type) => (
                  <SelectItem key={type.value} value={type.value}>
                    {type.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Split between</Label>
            <div className="space-y-2 max-h-48 overflow-y-auto border rounded-md p-2">
              {members.map((member) => (
                <div key={member.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id={`member-${member.id}`}
                    checked={selectedMembers.includes(member.id)}
                    onChange={() => toggleMember(member.id)}
                    className="h-4 w-4"
                    disabled={pending}
                  />
                  <label
                    htmlFor={`member-${member.id}`}
                    className="flex-1 text-sm"
                  >
                    {member.name}
                  </label>
                  {selectedMembers.includes(member.id) &&
                    splitType !== "equal" && (
                      <Input
                        type="number"
                        step={splitType === "shares" ? "1" : "0.01"}
                        min="0"
                        className="w-24 h-8 text-sm"
                        placeholder={
                          splitType === "exact"
                            ? "Amount"
                            : splitType === "percentage"
                            ? "%"
                            : "Shares"
                        }
                        value={
                          splitType === "exact"
                            ? customSplits[member.id]?.amount || ""
                            : splitType === "percentage"
                            ? customSplits[member.id]?.percentage || ""
                            : customSplits[member.id]?.shares || "1"
                        }
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          setCustomSplits((prev) => ({
                            ...prev,
                            [member.id]: {
                              ...prev[member.id],
                              [splitType === "exact"
                                ? "amount"
                                : splitType === "percentage"
                                ? "percentage"
                                : "shares"]: isNaN(val) ? undefined : val,
                            },
                          }));
                        }}
                        disabled={pending}
                      />
                    )}
                </div>
              ))}
            </div>
          </div>

          {error && (
            <div className="text-sm text-destructive bg-destructive/10 p-3 rounded-md">
              {error}
            </div>
          )}

          <div className="flex gap-2 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Adding...
                </>
              ) : (
                "Add Expense"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
