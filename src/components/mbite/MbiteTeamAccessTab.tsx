import React, { useMemo, useState } from 'react';
import {
  UserPlus,
  Users,
  ShieldCheck,
  ShieldAlert,
  Trash2,
  CheckCircle2,
  Clock,
  Lock,
} from 'lucide-react';
import type { StandaloneMbiteVendor } from '../../utils/standaloneMbiteLogic';
import {
  type MbiteTeamMember,
  type MbiteTeamRole,
  MBITE_TEAM_ROLE_PERMISSIONS,
  inviteMbiteTeamMember,
  updateMbiteTeamMemberRole,
  revokeMbiteTeamMemberAccess,
  activatePendingTeamMember,
} from '../../utils/mbiteGrowthWalletLogic';

interface MbiteTeamAccessTabProps {
  vendor: StandaloneMbiteVendor;
  teamMembers: MbiteTeamMember[];
  setTeamMembers: React.Dispatch<React.SetStateAction<MbiteTeamMember[]>>;
  activeTeamRole: MbiteTeamRole;
  onChangeActiveTeamRole: (role: MbiteTeamRole) => void;
  onNotify?: (msg: string) => void;
}

export const MbiteTeamAccessTab: React.FC<MbiteTeamAccessTabProps> = ({
  vendor,
  teamMembers,
  setTeamMembers,
  activeTeamRole,
  onChangeActiveTeamRole,
  onNotify,
}) => {
  const [inviteName, setInviteName] = useState('');
  const [inviteContact, setInviteContact] = useState('');
  const [inviteRole, setInviteRole] = useState<Exclude<MbiteTeamRole, 'owner'>>('admin_manager');
  const [inviteError, setInviteError] = useState<string | null>(null);

  const vendorMembers = useMemo(
    () => teamMembers.filter((m) => m.vendorSlug === vendor.storeSlug),
    [teamMembers, vendor.storeSlug]
  );

  const activeCount = vendorMembers.filter((m) => m.status === 'Active').length;
  const pendingCount = vendorMembers.filter((m) => m.status === 'Invite Pending').length;

  const canManageTeam = activeTeamRole === 'owner';

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteError(null);
    if (!canManageTeam) {
      setInviteError('Only the Store Owner can send new team invitations.');
      return;
    }

    const res = inviteMbiteTeamMember(teamMembers, {
      vendorSlug: vendor.storeSlug,
      name: inviteName,
      contact: inviteContact,
      role: inviteRole,
    });

    if (!res.success || !res.member) {
      setInviteError(res.error || 'Could not send team invite.');
      return;
    }

    setTeamMembers(res.members);
    setInviteName('');
    setInviteContact('');
    onNotify?.(
      `Invitation sent to ${res.member.name} (${MBITE_TEAM_ROLE_PERMISSIONS[res.member.role].label}).`
    );
  };

  const handleRoleChange = (member: MbiteTeamMember, nextRole: Exclude<MbiteTeamRole, 'owner'>) => {
    if (!canManageTeam || member.role === 'owner') return;
    setTeamMembers((prev) => updateMbiteTeamMemberRole(prev, member.id, nextRole));
    onNotify?.(
      `Updated ${member.name}'s role to ${MBITE_TEAM_ROLE_PERMISSIONS[nextRole].label}.`
    );
  };

  const handleRevoke = (member: MbiteTeamMember) => {
    if (!canManageTeam || member.role === 'owner') return;
    setTeamMembers((prev) => revokeMbiteTeamMemberAccess(prev, member.id));
    onNotify?.(`Revoked storefront dashboard access for ${member.name}.`);
  };

  const handleAcceptPendingInvite = (member: MbiteTeamMember) => {
    if (!canManageTeam) return;
    setTeamMembers((prev) => activatePendingTeamMember(prev, member.id));
    onNotify?.(`${member.name} marked Active.`);
  };

  return (
    <section aria-label="Team Invites, Access and Role-Based Permissions" className="space-y-6 pb-16">
      {/* Header Bar */}
      <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] font-semibold text-zinc-500">
            Access Control
          </div>
          <h1 className="text-lg font-extrabold text-[#09090B]">
            Team Invites, Access &amp; Role-Based Permissions
          </h1>
          <p className="text-xs text-zinc-500 max-w-2xl">
            Delegate catalog, marketing, shipping, and buyer chat operations safely while locking escrow wallet withdrawals strictly to the Store Owner.
          </p>
        </div>

        {/* Active Role Preview Switcher */}
        <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] p-3 space-y-1.5 shrink-0">
          <div className="text-[11px] font-bold text-zinc-600">
            Active Dashboard Session Role (RBAC Guard Preview)
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['owner', 'admin_manager', 'fulfillment_support'] as MbiteTeamRole[]).map((roleKey) => {
              const info = MBITE_TEAM_ROLE_PERMISSIONS[roleKey];
              const active = activeTeamRole === roleKey;
              return (
                <button
                  key={roleKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onChangeActiveTeamRole(roleKey)}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                    active
                      ? 'bg-[#09090B] text-white'
                      : 'bg-white border border-[#E4E4E7] text-zinc-700 hover:bg-[#F4F4F5]'
                  }`}
                >
                  {info.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 12-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 4 Cols: Invite Member Form + Role Matrix */}
        <div className="lg:col-span-4 space-y-5">
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-4">
            <div className="border-b border-[#E4E4E7] pb-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[#09090B]">Invite Team Member</h2>
                <p className="text-xs text-zinc-500 mt-0.5">
                  Send dashboard access via Email or WhatsApp.
                </p>
              </div>
              <UserPlus className="w-4 h-4 text-zinc-400" />
            </div>

            {!canManageTeam ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 space-y-1.5">
                <div className="font-bold flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-700" />
                  <span>Owner Permission Required</span>
                </div>
                <p>
                  You are currently previewing as{' '}
                  <strong>{MBITE_TEAM_ROLE_PERMISSIONS[activeTeamRole].label}</strong>. Switch back to{' '}
                  <strong>Store Owner</strong> above to invite or revoke team members.
                </p>
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="team-invite-name"
                    className="block text-xs font-bold text-zinc-800"
                  >
                    Full Name
                  </label>
                  <input
                    id="team-invite-name"
                    type="text"
                    value={inviteName}
                    onChange={(e) => {
                      setInviteName(e.target.value);
                      if (inviteError) setInviteError(null);
                    }}
                    placeholder="e.g. Tunde Balogun"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs text-[#09090B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="team-invite-contact"
                    className="block text-xs font-bold text-zinc-800"
                  >
                    Email Address or WhatsApp Number
                  </label>
                  <input
                    id="team-invite-contact"
                    type="text"
                    value={inviteContact}
                    onChange={(e) => {
                      setInviteContact(e.target.value);
                      if (inviteError) setInviteError(null);
                    }}
                    placeholder="e.g. tunde@brandname.com or +234 803 000 1111"
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white font-mono text-xs text-[#09090B]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="team-invite-role"
                    className="block text-xs font-bold text-zinc-800"
                  >
                    Assigned Role
                  </label>
                  <select
                    id="team-invite-role"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as Exclude<MbiteTeamRole, 'owner'>)
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] focus:bg-white text-xs font-semibold text-[#09090B]"
                  >
                    <option value="admin_manager">
                      Admin / Manager (No Withdrawals)
                    </option>
                    <option value="fulfillment_support">
                      Fulfillment / Support (Orders &amp; Chats Only)
                    </option>
                  </select>
                </div>

                <div className="rounded-lg border border-[#E4E4E7] bg-[#F7F7F5] p-3 text-[11px] text-zinc-600 leading-relaxed">
                  <span className="font-bold text-zinc-800">Role Scope: </span>
                  {MBITE_TEAM_ROLE_PERMISSIONS[inviteRole].description}
                </div>

                {inviteError && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{inviteError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-[#09090B] hover:bg-zinc-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <UserPlus className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Send Team Invite</span>
                </button>
              </form>
            )}
          </div>

          {/* Role Permission Matrix */}
          <div className="bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] p-5 space-y-3">
            <h3 className="text-xs font-extrabold text-[#09090B]">
              Permission Guardrails Summary
            </h3>
            <div className="divide-y divide-[#E4E4E7] text-xs">
              <div className="py-2.5 space-y-0.5">
                <div className="font-bold text-[#09090B]">Admin / Manager</div>
                <div className="text-zinc-500">
                  Manage catalog, orders, social links, and marketing campaigns. Strictly restricted from triggering Escrow Wallet withdrawals or modifying settlement bank rails.
                </div>
              </div>
              <div className="py-2.5 space-y-0.5">
                <div className="font-bold text-[#09090B]">Fulfillment / Support</div>
                <div className="text-zinc-500">
                  View incoming orders, update courier dispatch &amp; shipping status, and reply to buyer order-locked chats only. All financial, catalog, and settings routes are blocked.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 8 Cols: Active Team Table */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#E4E4E7] shadow-[0_1px_2px_rgba(9,9,11,0.03)] overflow-hidden">
          <div className="p-5 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#09090B] flex items-center gap-1.5">
                <Users className="w-4 h-4 text-zinc-600" />
                <span>Active Team Directory</span>
              </h2>
              <p className="text-xs text-zinc-500 mt-0.5 font-mono">
                {activeCount} Active · {pendingCount} Invite Pending · {vendorMembers.length} Total
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4E4E7] bg-[#F7F7F5] text-[11px] font-bold text-zinc-500">
                  <th className="py-3 px-3.5">Member Name</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4E4E7] text-xs">
                {vendorMembers.map((member) => {
                  const isOwner = member.role === 'owner';
                  const isPending = member.status === 'Invite Pending';
                  const roleMeta = MBITE_TEAM_ROLE_PERMISSIONS[member.role];

                  return (
                    <tr key={member.id} className="hover:bg-[#F7F7F5]/70 transition-colors">
                      <td className="py-3.5 px-3.5 max-w-[200px]">
                        <div className="font-bold text-[#09090B] truncate">{member.name}</div>
                        <div className="font-mono text-[11px] text-zinc-500 mt-0.5 truncate">
                          {member.contact}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isOwner ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#09090B]">
                            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>Store Owner</span>
                          </span>
                        ) : canManageTeam ? (
                          <select
                            aria-label={`Change role for ${member.name}`}
                            value={member.role}
                            onChange={(e) =>
                              handleRoleChange(
                                member,
                                e.target.value as Exclude<MbiteTeamRole, 'owner'>
                              )
                            }
                            className="px-2 py-1.5 rounded-md border border-[#E4E4E7] bg-white text-[11px] font-semibold text-zinc-800 cursor-pointer max-w-[155px]"
                          >
                            <option value="admin_manager">Admin / Manager</option>
                            <option value="fulfillment_support">Fulfillment / Support</option>
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-zinc-700">
                            {roleMeta.label}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isPending ? (
                          <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Invite Pending</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Active</span>
                          </span>
                        )}
                        <div className="font-mono text-[10px] text-zinc-400 mt-0.5">
                          {member.lastActiveAt
                            ? `Active ${member.lastActiveAt}`
                            : `Invited ${member.invitedAt}`}
                        </div>
                      </td>

                      <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                        {isOwner ? (
                          <span className="font-mono text-[11px] text-zinc-400">Primary</span>
                        ) : canManageTeam ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => handleAcceptPendingInvite(member)}
                                className="px-2.5 py-1.5 rounded-md border border-[#E4E4E7] bg-[#F7F7F5] hover:bg-[#F4F4F5] text-zinc-700 text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                Activate
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Revoke access for ${member.name}`}
                              onClick={() => handleRevoke(member)}
                              className="px-2.5 py-1.5 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              <span>Revoke</span>
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-zinc-400">Read-only</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
};
