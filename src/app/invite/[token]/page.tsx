import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { acceptInvitation } from "@/lib/actions/groups";
import { db, groupInvitations, groups } from "@/lib/db";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Wallet, AlertCircle, CheckCircle } from "lucide-react";

export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const user = await getCurrentUser();

  // Find the invitation
  const invitation = await db.query.groupInvitations.findFirst({
    where: eq(groupInvitations.token, token),
    with: {
      group: true,
    },
  });

  // Check if invitation exists
  if (!invitation) {
    return (
      <InvitationError
        title="Invalid Invitation"
        description="This invitation link is invalid or has been removed."
      />
    );
  }

  // Check if already accepted
  if (invitation.acceptedAt) {
    return (
      <InvitationError
        title="Invitation Already Used"
        description="This invitation has already been accepted."
        showDashboardLink
      />
    );
  }

  // Check if expired
  if (new Date() > invitation.expiresAt) {
    return (
      <InvitationError
        title="Invitation Expired"
        description="This invitation has expired. Please ask the group admin for a new invitation."
      />
    );
  }

  // If user is not logged in, redirect to auth with return URL
  if (!user) {
    const returnUrl = encodeURIComponent(`/invite/${token}`);
    redirect(`/auth?mode=signup&returnUrl=${returnUrl}`);
  }

  // User is logged in, show accept invitation page
  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50 to-white flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link href="/" className="flex items-center justify-center gap-2 mb-4">
            <Wallet className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold text-primary">Splitwise</span>
          </Link>
          <CardTitle className="text-2xl">You&apos;re Invited!</CardTitle>
          <CardDescription>
            You&apos;ve been invited to join a group
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="text-center p-4 bg-gray-50 rounded-lg">
            <h3 className="text-lg font-semibold">{invitation.group?.name}</h3>
            {invitation.group?.description && (
              <p className="text-sm text-muted-foreground mt-1">
                {invitation.group.description}
              </p>
            )}
          </div>

          <form
            action={async () => {
              "use server";
              await acceptInvitation(token);
            }}
          >
            <Button type="submit" className="w-full" size="lg">
              Join Group
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            Signed in as {user.email}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function InvitationError({
  title,
  description,
  showDashboardLink = false,
}: {
  title: string;
  description: string;
  showDashboardLink?: boolean;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50 to-white flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <Link href="/" className="flex items-center justify-center gap-2 mb-4">
            <Wallet className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold text-primary">Splitwise</span>
          </Link>
          <AlertCircle className="h-12 w-12 text-amber-500 mx-auto mb-4" />
          <CardTitle className="text-2xl">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          {showDashboardLink ? (
            <Link href="/dashboard">
              <Button className="w-full">Go to Dashboard</Button>
            </Link>
          ) : (
            <Link href="/">
              <Button className="w-full" variant="outline">
                Go Home
              </Button>
            </Link>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
