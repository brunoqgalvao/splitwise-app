"use client";

import { useState, useTransition } from "react";
import { createSettlement } from "@/lib/actions/settlements";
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

interface AddSettlementDialogProps {
  children: React.ReactNode;
  groupId: string;
  members: Array<Pick<User, "id" | "name" | "email">>;
  defaultPayerId?: string;
  defaultPayeeId?: string;
  defaultAmount?: number;
}

export function AddSettlementDialog({
  children,
  groupId,
  members,
  defaultPayerId,
  defaultPayeeId,
  defaultAmount,
}: AddSettlementDialogProps) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const [payerId, setPayerId] = useState(defaultPayerId || "");
  const [payeeId, setPayeeId] = useState(defaultPayeeId || "");
  const [amount, setAmount] = useState(defaultAmount?.toFixed(2) || "");
  const [notes, setNotes] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!payerId || !payeeId || !amount) {
      setError("Please fill in all required fields");
      return;
    }

    if (payerId === payeeId) {
      setError("Payer and payee must be different");
      return;
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Please enter a valid amount");
      return;
    }

    startTransition(async () => {
      const result = await createSettlement({
        groupId,
        payerId,
        payeeId,
        amount: parsedAmount,
        currency: "USD",
        notes: notes || undefined,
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
    setPayerId(defaultPayerId || "");
    setPayeeId(defaultPayeeId || "");
    setAmount(defaultAmount?.toFixed(2) || "");
    setNotes("");
    setError(null);
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => {
      setOpen(isOpen);
      if (isOpen) {
        // Reset to defaults when opening
        setPayerId(defaultPayerId || "");
        setPayeeId(defaultPayeeId || "");
        setAmount(defaultAmount?.toFixed(2) || "");
      } else {
        resetForm();
      }
    }}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Record Settlement</DialogTitle>
          <DialogDescription>
            Record a payment between group members
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="payer">Who paid?</Label>
            <Select value={payerId} onValueChange={setPayerId} disabled={pending}>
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
            <Label htmlFor="payee">Who received?</Label>
            <Select value={payeeId} onValueChange={setPayeeId} disabled={pending}>
              <SelectTrigger>
                <SelectValue placeholder="Select who received" />
              </SelectTrigger>
              <SelectContent>
                {members
                  .filter((m) => m.id !== payerId)
                  .map((member) => (
                    <SelectItem key={member.id} value={member.id}>
                      {member.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>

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
            <Label htmlFor="notes">Notes (optional)</Label>
            <Input
              id="notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Venmo, Cash, etc."
              disabled={pending}
            />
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
                  Recording...
                </>
              ) : (
                "Record Payment"
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
