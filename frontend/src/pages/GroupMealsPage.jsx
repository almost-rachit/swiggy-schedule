import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Flame,
  Plus,
  Share2,
  SlidersHorizontal,
  Store,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useMealPlanner } from '../context/MealPlannerContext.jsx';
import {
  addGroupMemberApi,
  confirmGroupOrderApi,
  createGroupApi,
  fetchGroupsApi,
  removeGroupMemberApi,
  updateGroupApi,
  updateGroupMemberApi,
} from '../services/groupService.js';
import { formatTime12h } from '../utils/istDate.js';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import DishPhoto from '../components/ui/DishPhoto.jsx';
import FoodTypeBadge from '../components/ui/FoodTypeBadge.jsx';
import MemberPreferenceModal from '../components/MemberPreferenceModal.jsx';
import CreateGroupModal from '../components/CreateGroupModal.jsx';
import ConfirmCelebration from '../components/ConfirmCelebration.jsx';
import { LoadingState, ErrorState } from '../components/StateFeedback.jsx';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDaysList(days = []) {
  const sorted = [...days].map(Number).filter((d) => d >= 0 && d <= 6);
  if (sorted.length === 0) return 'Custom days';
  return sorted.map((d) => DAY_LABELS[d]).join(', ');
}

function formatDietLabel(diet) {
  if (diet === 'egg') return 'Egg';
  if (diet === 'non_veg') return 'Non-Veg';
  return 'Veg';
}

export default function GroupMealsPage() {
  const { budgetSummary, refreshBudget, refreshOrderHistory, showToast } = useMealPlanner();

  const [groups, setGroups] = useState([]);
  const [restaurants, setRestaurants] = useState([]);
  const [catalogue, setCatalogue] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedSplit, setCopiedSplit] = useState(false);
  const [customizeMember, setCustomizeMember] = useState(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoommateName, setNewRoommateName] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [orderMode, setOrderMode] = useState('schedule'); // 'schedule' | 'order_now'
  const [celebrationKey, setCelebrationKey] = useState(0);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchGroupsApi();
      const nextGroups = Array.isArray(data?.groups) ? data.groups : [];
      setGroups(nextGroups);
      setRestaurants(Array.isArray(data?.restaurants) ? data.restaurants : []);
      setCatalogue(Array.isArray(data?.catalogue) ? data.catalogue : []);
      setSelectedGroupId((prev) =>
        prev && nextGroups.some((g) => g.id === prev) ? prev : nextGroups[0]?.id || ''
      );
    } catch (err) {
      setError(err?.message || 'Could not load group meals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGroups();
  }, [loadGroups]);

  const activeGroup = groups.find((g) => g.id === selectedGroupId) || groups[0] || null;
  const split = activeGroup?.split || null;
  const restaurantMenu = activeGroup?.restaurant_menu || [];

  function replaceGroupInState(updatedGroup) {
    setGroups((prev) => prev.map((g) => (g.id === updatedGroup.id ? updatedGroup : g)));
  }

  async function handleCopyCode() {
    if (!activeGroup?.invite_code) return;
    try {
      await navigator.clipboard.writeText(activeGroup.invite_code);
    } catch {
      // ignore clipboard errors in headless mode
    }
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  }

  async function handleCopySplit() {
    if (!activeGroup || !split) return;
    const lines = [
      `${activeGroup.name} (${activeGroup.restaurant_name})`,
      ...split.members
        .filter((m) => !m.is_skipped)
        .map((m) => `${m.display_name}: Rs.${m.payableTotal}`),
      `Total: Rs.${split.grandTotal} | Saved Rs.${split.totalDeliverySavings} on delivery`,
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
    } catch {
      // ignore clipboard errors
    }
    setCopiedSplit(true);
    showToast('Split summary copied for WhatsApp!', 'success');
    window.setTimeout(() => setCopiedSplit(false), 1800);
  }

  async function handleToggleActive() {
    if (!activeGroup) return;
    const res = await updateGroupApi(activeGroup.id, { is_active: !activeGroup.is_active });
    replaceGroupInState(res.group);
    showToast(
      res.group.is_active ? 'Group schedule resumed.' : 'Group schedule paused.',
      'info'
    );
  }

  async function handleSaveMember(memberId, patch) {
    if (!activeGroup) return;
    const res = await updateGroupMemberApi(activeGroup.id, memberId, patch);
    replaceGroupInState(res.group);
    showToast('Friend choice updated!', 'success');
  }

  async function handleAddRoommate(e) {
    e.preventDefault();
    if (!activeGroup || !newRoommateName.trim() || addingMember) return;
    setAddingMember(true);
    try {
      const res = await addGroupMemberApi(activeGroup.id, {
        display_name: newRoommateName.trim(),
      });
      replaceGroupInState(res.group);
      setNewRoommateName('');
      showToast('Friend added to group!', 'success');
    } catch (err) {
      showToast(err?.message || 'Could not add friend.', 'error');
    } finally {
      setAddingMember(false);
    }
  }

  async function handleRemoveMember(memberId) {
    if (!activeGroup) return;
    try {
      const res = await removeGroupMemberApi(activeGroup.id, memberId);
      replaceGroupInState(res.group);
      showToast('Friend removed.', 'info');
    } catch (err) {
      showToast(err?.message || 'Could not remove friend.', 'error');
    }
  }

  async function handleCreateGroup(payload) {
    const res = await createGroupApi(payload);
    setGroups((prev) => [...prev, res.group]);
    setSelectedGroupId(res.group.id);
    showToast(`Created "${res.group.name}"!`, 'success');
  }

  async function handleConfirmGroupOrder() {
    if (!activeGroup || confirming) return;
    setConfirming(true);
    try {
      const res = await confirmGroupOrderApi(activeGroup.id);
      replaceGroupInState(res.group);
      await Promise.all([refreshBudget(), refreshOrderHistory()]);
      setCelebrationKey((k) => k + 1);
      showToast(
        `Group order confirmed! Your share: ₹${res.receipt.your_share}`,
        'success'
      );
    } catch (err) {
      showToast(err?.message || 'Could not confirm group order.', 'error');
    } finally {
      setConfirming(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6 lg:px-8">
        <LoadingState message="Loading friend groups..." />
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto w-full max-w-5xl px-4 pt-6 sm:px-6 lg:px-8">
        <ErrorState title="Could not load groups" description={error} onRetry={loadGroups} />
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-5xl min-w-0 space-y-6 px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8">
      <ConfirmCelebration triggerKey={celebrationKey} label="Group order confirmed!" />

      {/* Page Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="savor-page-title">Group Meals</h1>
          <p className="mt-1 text-sm text-savor-secondary">
            Order together from one restaurant and split the bill to the exact rupee.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label="Group order timing"
            className="inline-flex rounded-full border border-savor-border bg-savor-subtle p-1"
          >
            {[
              { id: 'schedule', label: 'Schedule' },
              { id: 'order_now', label: 'Order now' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                aria-pressed={orderMode === m.id}
                onClick={() => setOrderMode(m.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                  orderMode === m.id
                    ? 'bg-savor-surface text-savor-primary shadow-sm'
                    : 'text-savor-secondary hover:text-savor-fg'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New group
          </Button>
        </div>
      </div>

      {/* Group Selector Pills */}
      {groups.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => {
            const selected = g.id === activeGroup?.id;
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={selected}
                onClick={() => setSelectedGroupId(g.id)}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selected
                    ? 'border-savor-softBorder bg-savor-softBg text-savor-softFg'
                    : 'border-savor-border bg-savor-surface text-savor-secondary hover:bg-savor-subtle'
                }`}
              >
                {g.name}
              </button>
            );
          })}
        </div>
      )}

      {activeGroup && split && (
        <>
          {/* Shared Schedule Header Card */}
          <Card className="space-y-4 p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-savor-fg">{activeGroup.name}</h2>
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="inline-flex items-center gap-1.5 rounded-full border border-savor-border bg-savor-subtle px-2.5 py-0.5 text-xs font-bold tracking-wider text-savor-fg hover:border-savor-softBorder"
                  >
                    {copiedCode ? (
                      <Check className="h-3 w-3 text-savor-successFg" aria-hidden="true" />
                    ) : (
                      <Copy className="h-3 w-3 text-savor-muted" aria-hidden="true" />
                    )}
                    <span>{copiedCode ? 'Copied' : activeGroup.invite_code}</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-savor-secondary tabular-nums">
                  {orderMode === 'order_now' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-savor-softBg px-2.5 py-0.5 text-[11px] font-bold text-savor-softFg">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      Order now · ETA ~25 min
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                    {activeGroup.members.length} friends
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3.5 w-3.5 text-savor-primary" aria-hidden="true" />
                    {formatDaysList(activeGroup.days_of_week)} ·{' '}
                    {formatTime12h(activeGroup.scheduled_time)}
                  </span>
                </div>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={Boolean(activeGroup.is_active)}
                onClick={handleToggleActive}
                className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  activeGroup.is_active
                    ? 'border-savor-successBorder bg-savor-successBg text-savor-successFg'
                    : 'border-savor-border bg-savor-mutedBg text-savor-secondary'
                }`}
              >
                <span>{activeGroup.is_active ? 'Active' : 'Paused'}</span>
              </button>
            </div>

            {/* Single-Restaurant Enforcement Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-savor-softBorder bg-savor-softBg px-4 py-3 text-xs">
              <div className="flex items-center gap-2 font-bold text-savor-softFg">
                <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{activeGroup.restaurant_name}</span>
              </div>
              <span className="font-semibold text-savor-fg tabular-nums">
                1 restaurant · 1 delivery · Save ₹{split.perPersonDeliverySavings}/person
              </span>
            </div>
          </Card>

          <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
            {/* Roommate Cards Column */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-savor-fg">Friend orders</h3>
                <span className="text-xs text-savor-secondary tabular-nums">
                  {split.activeCount} ordering today
                </span>
              </div>

              <div className="space-y-3">
                {split.members.map((member) => {
                  const dish = restaurantMenu.find((d) => d.id === member.selected_dish_id);
                  return (
                    <Card
                      key={member.id}
                      className={`p-4 transition-opacity ${
                        member.is_skipped ? 'opacity-60' : 'opacity-100'
                      }`}
                    >
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="flex min-w-0 flex-1 items-center gap-3">
                          <DishPhoto
                            dish={dish || member.selected_dish_name}
                            className="h-16 w-16 shrink-0 rounded-2xl"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-savor-softBg text-[10px] font-bold text-savor-softFg">
                                {member.avatar_seed}
                              </span>
                              <span className="text-xs font-bold text-savor-secondary">
                                {member.display_name}
                                {member.is_owner ? ' (You)' : ''}
                              </span>
                              {member.is_skipped && (
                                <span className="rounded-full bg-savor-mutedBg px-2 py-0.5 text-[11px] font-semibold text-savor-muted">
                                  Skipped
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <FoodTypeBadge dish={dish || member.dietary_preference} />
                              <span className="truncate text-sm font-bold text-savor-fg">
                                {member.selected_dish_name}
                              </span>
                              <span className="shrink-0 text-sm font-bold tabular-nums text-savor-fg">
                                · ₹{member.selected_dish_price}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full bg-savor-subtle px-2 py-0.5 text-[11px] font-medium text-savor-secondary">
                                {formatDietLabel(member.dietary_preference)}
                              </span>
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-savor-subtle px-2 py-0.5 text-[11px] font-medium capitalize text-savor-secondary">
                                <Flame className="h-3 w-3 text-savor-primary" aria-hidden="true" />
                                {member.spice_level}
                              </span>
                              {member.custom_note && (
                                <span className="rounded-full border border-savor-border bg-savor-surface px-2 py-0.5 text-[11px] font-medium text-savor-fg">
                                  {member.custom_note}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 sm:shrink-0">
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => setCustomizeMember(member)}
                          >
                            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                            Customize
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              handleSaveMember(member.id, {
                                is_skipped: !member.is_skipped,
                              })
                            }
                          >
                            {member.is_skipped ? 'Add back' : 'Skip'}
                          </Button>
                          {!member.is_owner && (
                            <button
                              type="button"
                              aria-label={`Remove ${member.display_name}`}
                              onClick={() => handleRemoveMember(member.id)}
                              className="grid h-8 w-8 place-items-center rounded-lg text-savor-muted hover:bg-savor-errorBg hover:text-savor-errorFg"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Quick Inline Add Roommate */}
              <Card className="p-3.5">
                <form onSubmit={handleAddRoommate} className="flex gap-2">
                  <input
                    type="text"
                    value={newRoommateName}
                    onChange={(e) => setNewRoommateName(e.target.value)}
                    placeholder="Add friend name or Swiggy email..."
                    aria-label="New friend name"
                    className="h-10 flex-1 rounded-xl border border-savor-input bg-savor-surface px-3 text-sm text-savor-fg placeholder:text-savor-muted focus:border-savor-primary focus:outline-none focus:ring-2 focus:ring-savor-primary/20"
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    size="sm"
                    loading={addingMember}
                    disabled={!newRoommateName.trim() || addingMember}
                    className="h-10 px-4"
                  >
                    <UserPlus className="h-4 w-4" aria-hidden="true" />
                    Add friend
                  </Button>
                </form>
              </Card>
            </div>

            {/* Individual Bill Split Column */}
            <aside className="space-y-4">
              <Card className="space-y-4 p-5 lg:sticky lg:top-24">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-base font-bold text-savor-fg">Bill split</h3>
                  <span className="rounded-full bg-savor-successBg px-2.5 py-0.5 text-xs font-bold tabular-nums text-savor-successFg">
                    Saved ₹{split.totalDeliverySavings}
                  </span>
                </div>

                <div className="divide-y divide-savor-border text-sm tabular-nums">
                  {split.members.map((m) => (
                    <div
                      key={m.id}
                      className={`flex items-center justify-between gap-2 py-2.5 ${
                        m.is_skipped ? 'opacity-45 line-through' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-savor-fg">
                          {m.display_name}
                          {m.is_owner ? ' (You)' : ''}
                        </div>
                        {!m.is_skipped && (
                          <div className="text-[11px] text-savor-muted">
                            ₹{m.itemTotal} dish + ₹{m.deliveryShare + m.platformShare} fees
                          </div>
                        )}
                      </div>
                      <span className="font-bold text-savor-fg">₹{m.payableTotal}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 rounded-2xl border border-savor-softBorder bg-savor-softBg p-3.5 tabular-nums">
                  <div className="flex items-center justify-between text-xs font-semibold text-savor-secondary">
                    <span>Group total</span>
                    <span className="font-bold text-savor-fg">₹{split.grandTotal}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm font-bold text-savor-softFg">
                    <span>Your share</span>
                    <span className="text-lg">₹{split.currentUserShare}</span>
                  </div>
                  {budgetSummary && (
                    <div className="text-[11px] text-savor-secondary">
                      {budgetSummary.remaining >= split.currentUserShare
                        ? `Fits your ₹${budgetSummary.remaining.toLocaleString('en-IN')} left`
                        : `₹${split.currentUserShare - budgetSummary.remaining} over remaining budget`}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <Button
                    className="min-h-[46px] w-full justify-center"
                    loading={confirming}
                    disabled={confirming || split.activeCount === 0}
                    onClick={handleConfirmGroupOrder}
                  >
                    {confirming ? 'Confirming...' : 'Confirm group order'}
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="w-full justify-center"
                    onClick={handleCopySplit}
                  >
                    {copiedSplit ? (
                      <Check className="h-3.5 w-3.5 text-savor-successFg" aria-hidden="true" />
                    ) : (
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {copiedSplit ? 'Copied split' : 'Copy split for WhatsApp'}
                  </Button>
                </div>
              </Card>
            </aside>
          </div>
        </>
      )}

      {/* Customize Member Modal */}
      <MemberPreferenceModal
        open={Boolean(customizeMember)}
        onClose={() => setCustomizeMember(null)}
        member={customizeMember}
        restaurantName={activeGroup?.restaurant_name || ''}
        restaurantMenu={restaurantMenu}
        onSave={handleSaveMember}
      />

      {/* Create Group Modal */}
      <CreateGroupModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        restaurants={restaurants}
        catalogue={catalogue}
        onCreate={handleCreateGroup}
      />
    </main>
  );
}
