import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Users,
  Receipt,
  PieChart,
  ArrowRight,
  CheckCircle,
  Wallet
} from "lucide-react";

export default async function Home() {
  const user = await getCurrentUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-green-50 to-white">
      {/* Header */}
      <header className="container mx-auto px-4 py-6">
        <nav className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="h-8 w-8 text-primary" />
            <span className="text-2xl font-bold text-primary">Splitwise</span>
          </div>
          <div className="flex items-center gap-4">
            <Link href="/auth?mode=signin">
              <Button variant="ghost">Sign In</Button>
            </Link>
            <Link href="/auth?mode=signup">
              <Button>Get Started</Button>
            </Link>
          </div>
        </nav>
      </header>

      {/* Hero Section */}
      <section className="container mx-auto px-4 py-20 text-center">
        <h1 className="text-5xl md:text-6xl font-bold text-gray-900 mb-6">
          Split Expenses,<br />
          <span className="text-primary">Not Friendships</span>
        </h1>
        <p className="text-xl text-gray-600 mb-8 max-w-2xl mx-auto">
          Keep track of shared expenses with roommates, trips, groups, and more.
          Know who owes who, and settle up easily.
        </p>
        <div className="flex flex-col sm:flex-row gap-4 justify-center">
          <Link href="/auth?mode=signup">
            <Button size="lg" className="gap-2">
              Start Splitting Free <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="#features">
            <Button size="lg" variant="outline">
              Learn More
            </Button>
          </Link>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="container mx-auto px-4 py-20">
        <h2 className="text-3xl font-bold text-center mb-12">
          Everything You Need to Split Expenses
        </h2>
        <div className="grid md:grid-cols-3 gap-8">
          <FeatureCard
            icon={<Users className="h-10 w-10" />}
            title="Group Management"
            description="Create groups for trips, roommates, events, or anything else. Invite members via email."
          />
          <FeatureCard
            icon={<Receipt className="h-10 w-10" />}
            title="Expense Tracking"
            description="Add expenses and split them equally, by percentage, shares, or exact amounts."
          />
          <FeatureCard
            icon={<PieChart className="h-10 w-10" />}
            title="Smart Balances"
            description="See who owes who at a glance. Debts are automatically simplified to minimize payments."
          />
        </div>
      </section>

      {/* How It Works */}
      <section className="bg-gray-50 py-20">
        <div className="container mx-auto px-4">
          <h2 className="text-3xl font-bold text-center mb-12">
            How It Works
          </h2>
          <div className="grid md:grid-cols-4 gap-8">
            <StepCard
              number="1"
              title="Create a Group"
              description="Start by creating a group for your trip, apartment, or event"
            />
            <StepCard
              number="2"
              title="Add Members"
              description="Invite friends via email to join your group"
            />
            <StepCard
              number="3"
              title="Log Expenses"
              description="Add expenses as they happen and split them your way"
            />
            <StepCard
              number="4"
              title="Settle Up"
              description="See simplified debts and record payments when settling"
            />
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="container mx-auto px-4 py-20 text-center">
        <h2 className="text-3xl font-bold mb-4">
          Ready to Stop Keeping Track in Your Head?
        </h2>
        <p className="text-gray-600 mb-8">
          Join thousands of people who use Splitwise to split expenses fairly.
        </p>
        <Link href="/auth?mode=signup">
          <Button size="lg" className="gap-2">
            Create Your Free Account <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </section>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-12">
        <div className="container mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between">
            <div className="flex items-center gap-2 mb-4 md:mb-0">
              <Wallet className="h-6 w-6 text-primary" />
              <span className="text-xl font-bold text-white">Splitwise</span>
            </div>
            <p className="text-sm">
              Built with Next.js, Neon PostgreSQL, and deployed on Google Cloud
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function FeatureCard({
  icon,
  title,
  description,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
}) {
  return (
    <div className="bg-white rounded-xl p-6 shadow-sm border">
      <div className="text-primary mb-4">{icon}</div>
      <h3 className="text-xl font-semibold mb-2">{title}</h3>
      <p className="text-gray-600">{description}</p>
    </div>
  );
}

function StepCard({
  number,
  title,
  description,
}: {
  number: string;
  title: string;
  description: string;
}) {
  return (
    <div className="text-center">
      <div className="w-12 h-12 rounded-full bg-primary text-white text-xl font-bold flex items-center justify-center mx-auto mb-4">
        {number}
      </div>
      <h3 className="text-lg font-semibold mb-2">{title}</h3>
      <p className="text-gray-600 text-sm">{description}</p>
    </div>
  );
}
