import React, { useMemo, useState } from 'react';
import { Award, Check, Copy, Gift, Share2, Sparkles, Tag, Users } from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import Button from '../components/ui/Button.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';

const PARTNER_PERKS = [
  {
    id: 'perk-1',
    partner: 'Hostel Bowl Co.',
    offer: 'Free buttermilk on 5+ weekday bowls',
    tag: 'Campus exclusive',
  },
  {
    id: 'perk-2',
    partner: 'Madras Tiffin House',
    offer: '₹25 off morning combo before 9:30 AM',
    tag: 'Early bird',
  },
  {
    id: 'perk-3',
    partner: 'Wok & Roll Hostel Kitchen',
    offer: '₹30 off Roommate Group orders (3+)',
    tag: 'Group reward',
  },
];

export default function CampusRewardsPage() {
  const { orderHistory, showToast } = useMealPlanner();
  const [copied, setCopied] = useState(false);

  const referralCode = 'SWIGGYBLOCKB25';

  const stats = useMemo(() => {
    const confirmed = orderHistory.filter((o) => o.order_status === 'confirmed');
    const batchCount = confirmed.filter((o) => Boolean(o.campus_batch)).length;
    const saved = confirmed.reduce(
      (sum, o) => sum + Number(o.student_rewards_savings || 0),
      0
    );
    const budgetMeals = confirmed.filter((o) => Number(o.total_amount || 0) <= 150).length;
    return { confirmedCount: confirmed.length, batchCount, saved, budgetMeals };
  }, [orderHistory]);

  const challenges = [
    {
      id: 'ch-budget',
      title: 'Budget-Smart Week',
      desc: 'Confirm 5 meals under ₹150 to unlock a ₹30 voucher.',
      progress: Math.min(5, Math.max(2, stats.budgetMeals)),
      target: 5,
      reward: '₹30 off',
    },
    {
      id: 'ch-batch',
      title: 'Hostel Batch Champ',
      desc: 'Join 6 Campus Batch drops this month for extra ₹0 fee passes.',
      progress: Math.min(6, Math.max(3, stats.batchCount)),
      target: 6,
      reward: '3 free drops',
    },
    {
      id: 'ch-group',
      title: 'Roommate Crew Bonus',
      desc: 'Place 2 shared roommate orders with 3+ people.',
      progress: 1,
      target: 2,
      reward: '₹50 split bonus',
    },
  ];

  async function handleCopyReferral() {
    try {
      await navigator.clipboard.writeText(referralCode);
      setCopied(true);
      showToast('Referral code copied!', 'success');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      showToast(`Code: ${referralCode}`, 'info');
    }
  }

  return (
    <main className="w-full min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-7 lg:pt-7">
      <div>
        <h1 className="savor-page-title">Campus Rewards &amp; Community</h1>
        <p className="mt-1 text-sm text-savor-secondary">
          Earn perks from everyday affordable meals, group orders, and roommate referrals.
        </p>
      </div>

      {/* Rewards Summary */}
      <section className="grid gap-3 sm:grid-cols-3 tabular-nums">
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <Award className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            Student tier
          </div>
          <div className="mt-1 text-xl font-bold text-savor-fg">Batch Saver</div>
          <p className="mt-0.5 text-xs text-savor-successFg">₹0 delivery on campus batches</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <Sparkles className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            Actual savings unlocked
          </div>
          <div className="mt-1 text-xl font-bold text-savor-successFg">₹{stats.saved}</div>
          <p className="mt-0.5 text-xs text-savor-muted">Across {stats.batchCount} confirmed batch orders</p>
        </Card>
        <Card className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-savor-secondary">
            <Users className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
            Friends referred
          </div>
          <div className="mt-1 text-xl font-bold text-savor-fg">2 roommates</div>
          <p className="mt-0.5 text-xs text-savor-muted">₹100 credit earned</p>
        </Card>
      </section>

      {/* Active Campus Challenges */}
      <section aria-label="Campus food challenges" className="space-y-3">
        <h2 className="text-base font-bold text-savor-fg">Active campus challenges</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {challenges.map((ch) => {
            const pct = Math.min(100, Math.round((ch.progress / ch.target) * 100));
            return (
              <Card key={ch.id} className="flex flex-col justify-between gap-3 p-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-savor-fg">{ch.title}</h3>
                    <Badge tone="neutral">{ch.reward}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-savor-secondary">{ch.desc}</p>
                </div>
                <div className="space-y-1.5 tabular-nums">
                  <div className="flex justify-between text-[11px] font-semibold text-savor-secondary">
                    <span>
                      {ch.progress} / {ch.target} done
                    </span>
                    <span>{pct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-savor-subtle">
                    <div
                      className="h-full rounded-full bg-savor-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Roommate Referral Card */}
      <Card className="flex flex-wrap items-center justify-between gap-4 border-savor-softBorder bg-savor-softBg/45 p-5">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-savor-surface text-savor-primary">
            <Gift className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-savor-fg">Invite roommates, both get ₹50</h2>
            <p className="mt-0.5 text-xs text-savor-secondary">
              Share your Hostel Block B code. Credits apply automatically on their first scheduled meal.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded-lg border border-savor-border bg-savor-surface px-3 py-2 text-xs font-bold tracking-wider text-savor-fg">
            {referralCode}
          </span>
          <Button size="sm" onClick={handleCopyReferral}>
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy
              </>
            )}
          </Button>
          <Button variant="secondary" size="sm" onClick={handleCopyReferral}>
            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
            Share
          </Button>
        </div>
      </Card>

      {/* Exclusive Restaurant Partner Offers */}
      <section aria-label="Exclusive partner offers" className="space-y-3">
        <h2 className="text-base font-bold text-savor-fg">Exclusive campus partner perks</h2>
        <div className="grid gap-3 md:grid-cols-3">
          {PARTNER_PERKS.map((perk) => (
            <Card key={perk.id} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-savor-fg">{perk.partner}</span>
                <Tag className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-savor-primary">{perk.offer}</p>
              <Badge tone="neutral">{perk.tag}</Badge>
            </Card>
          ))}
        </div>
      </section>
    </main>
  );
}
