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
      <div className="bg-lifi-routing-wash rounded-[24px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="font-mono text-[11px] font-bold text-[#4635F5] dark:text-[#818CF8]">
            //team_rbac · Access Control
          </div>
          <h1 className="text-lg font-extrabold tracking-[-0.02em] text-[#0E1015] dark:text-white">
            Team Invites, Access &amp; Role-Based Permissions
          </h1>
          <p className="text-xs text-[#4B5563] dark:text-slate-400 max-w-2xl">
            Delegate catalog, marketing, shipping, and buyer chat operations safely while locking escrow wallet withdrawals strictly to the Store Owner.
          </p>
        </div>

        {/* Active Role Preview Switcher */}
        <div className="rounded-[18px] border border-[#E5E7EB] dark:border-[#262938] bg-white dark:bg-[#151823] p-3 space-y-1.5 shrink-0">
          <div className="text-[11px] font-bold text-[#4B5563] dark:text-slate-400">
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
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold cursor-pointer transition whitespace-nowrap ${
                    active
                      ? 'bg-[#4635F5] text-white'
                      : 'bg-[#F8F9FC] dark:bg-[#0E1015] border border-[#E5E7EB] dark:border-[#262938] text-[#0E1015] dark:text-slate-200 hover:bg-[#EEF0FF] dark:hover:bg-[#1B1F2E]'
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
          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-4">
            <div className="border-b border-[#E5E7EB] dark:border-[#262938] pb-3.5 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white">Invite Team Member</h2>
                <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5">
                  Send dashboard access via Email or WhatsApp.
                </p>
              </div>
              <UserPlus className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
            </div>

            {!canManageTeam ? (
              <div className="rounded-[16px] border border-[#C7D2FE] dark:border-[#4635F5]/35 bg-[#EEF0FF] dark:bg-[#4635F5]/10 p-4 text-xs text-[#0E1015] dark:text-white space-y-1.5">
                <div className="font-bold flex items-center gap-1.5 text-[#4635F5] dark:text-[#818CF8]">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Owner Permission Required</span>
                </div>
                <p className="text-[#4B5563] dark:text-slate-300">
                  You are currently previewing as{' '}
                  <strong className="text-[#0E1015] dark:text-white">{MBITE_TEAM_ROLE_PERMISSIONS[activeTeamRole].label}</strong>. Switch back to{' '}
                  <strong className="text-[#0E1015] dark:text-white">Store Owner</strong> above to invite or revoke team members.
                </p>
              </div>
            ) : (
              <form onSubmit={handleInviteSubmit} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="team-invite-name"
                    className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="team-invite-contact"
                    className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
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
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] font-mono text-xs text-[#0E1015] dark:text-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="team-invite-role"
                    className="block text-xs font-bold text-[#0E1015] dark:text-slate-200"
                  >
                    Assigned Role
                  </label>
                  <select
                    id="team-invite-role"
                    value={inviteRole}
                    onChange={(e) =>
                      setInviteRole(e.target.value as Exclude<MbiteTeamRole, 'owner'>)
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] focus:bg-white dark:focus:bg-[#151823] focus:outline-none focus:ring-2 focus:ring-[#4635F5] text-xs font-semibold text-[#0E1015] dark:text-white"
                  >
                    <option value="admin_manager">
                      Admin / Manager (No Withdrawals)
                    </option>
                    <option value="fulfillment_support">
                      Fulfillment / Support (Orders &amp; Chats Only)
                    </option>
                  </select>
                </div>

                <div className="rounded-2xl border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] p-3 text-[11px] text-[#4B5563] dark:text-slate-400 leading-relaxed">
                  <span className="font-bold text-[#0E1015] dark:text-white">Role Scope: </span>
                  {MBITE_TEAM_ROLE_PERMISSIONS[inviteRole].description}
                </div>

                {inviteError && (
                  <div
                    role="alert"
                    className="p-3 rounded-2xl border border-[#FECDD3] dark:border-[#E11D48]/40 bg-[#FFF1F2] dark:bg-[#E11D48]/15 text-[#E11D48] text-xs font-semibold flex items-center gap-2"
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>{inviteError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-5 rounded-full bg-[#4635F5] hover:bg-[#3B49DF] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <UserPlus className="w-3.5 h-3.5 text-[#10B981]" />
                  <span>Send Team Invite</span>
                </button>
              </form>
            )}
          </div>

          {/* Role Permission Matrix */}
          <div className="bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] p-5 space-y-3">
            <h3 className="text-xs font-extrabold text-[#0E1015] dark:text-white">
              Permission Guardrails Summary
            </h3>
            <div className="divide-y divide-[#E5E7EB] dark:divide-[#262938] text-xs">
              <div className="py-2.5 space-y-0.5">
                <div className="font-bold text-[#0E1015] dark:text-white">Admin / Manager</div>
                <div className="text-[#4B5563] dark:text-slate-400">
                  Manage catalog, orders, social links, and marketing campaigns. Strictly restricted from triggering Escrow Wallet withdrawals or modifying settlement bank rails.
                </div>
              </div>
              <div className="py-2.5 space-y-0.5">
                <div className="font-bold text-[#0E1015] dark:text-white">Fulfillment / Support</div>
                <div className="text-[#4B5563] dark:text-slate-400">
                  View incoming orders, update courier dispatch &amp; shipping status, and reply to buyer order-locked chats only. All financial, catalog, and settings routes are blocked.
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right 8 Cols: Active Team Table */}
        <div className="lg:col-span-8 bg-white dark:bg-[#151823] rounded-[20px] border border-[#E5E7EB] dark:border-[#262938] shadow-[0_1px_2px_rgba(14,16,21,0.03)] overflow-hidden">
          <div className="p-5 border-b border-[#E5E7EB] dark:border-[#262938] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-extrabold text-[#0E1015] dark:text-white flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#4635F5] dark:text-[#818CF8]" />
                <span>Active Team Directory</span>
              </h2>
              <p className="text-xs text-[#4B5563] dark:text-slate-400 mt-0.5 font-mono">
                {activeCount} Active · {pendingCount} Invite Pending · {vendorMembers.length} Total
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[11px] font-bold text-[#4B5563] dark:text-slate-400">
                  <th className="py-3 px-3.5">Member Name</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3">Status</th>
                  <th className="py-3 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5E7EB] dark:divide-[#262938] text-xs">
                {vendorMembers.map((member) => {
                  const isOwner = member.role === 'owner';
                  const isPending = member.status === 'Invite Pending';
                  const roleMeta = MBITE_TEAM_ROLE_PERMISSIONS[member.role];

                  return (
                    <tr key={member.id} className="hover:bg-[#F8F9FC] dark:hover:bg-[#0E1015]/60 transition-colors">
                      <td className="py-3.5 px-3.5 max-w-[200px]">
                        <div className="font-bold text-[#0E1015] dark:text-white truncate">{member.name}</div>
                        <div className="font-mono text-[11px] text-[#4B5563] dark:text-slate-400 mt-0.5 truncate">
                          {member.contact}
                        </div>
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isOwner ? (
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0E1015] dark:text-white">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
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
                            className="px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] text-[11px] font-semibold text-[#0E1015] dark:text-white cursor-pointer max-w-[155px]"
                          >
                            <option value="admin_manager">Admin / Manager</option>
                            <option value="fulfillment_support">Fulfillment / Support</option>
                          </select>
                        ) : (
                          <span className="text-xs font-semibold text-[#4B5563] dark:text-slate-300">
                            {roleMeta.label}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 whitespace-nowrap">
                        {isPending ? (
                          <span className="inline-flex items-center gap-1 text-[#4635F5] dark:text-[#818CF8] font-semibold">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>Invite Pending</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#10B981] font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>Active</span>
                          </span>
                        )}
                        <div className="font-mono text-[10px] text-[#4B5563] dark:text-slate-500 mt-0.5">
                          {member.lastActiveAt
                            ? `Active ${member.lastActiveAt}`
                            : `Invited ${member.invitedAt}`}
                        </div>
                      </td>

                      <td className="py-3.5 px-3.5 text-right whitespace-nowrap">
                        {isOwner ? (
                          <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-500">Primary</span>
                        ) : canManageTeam ? (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {isPending && (
                              <button
                                type="button"
                                onClick={() => handleAcceptPendingInvite(member)}
                                className="px-3 py-1 rounded-full border border-[#E5E7EB] dark:border-[#262938] bg-[#F8F9FC] dark:bg-[#0E1015] hover:bg-[#EEF0FF] text-[#0E1015] dark:text-white text-[11px] font-bold cursor-pointer whitespace-nowrap"
                              >
                                Activate
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Revoke access for ${member.name}`}
                              onClick={() => handleRevoke(member)}
                              className="px-3 py-1 rounded-full border border-[#FECDD3] dark:border-[#E11D48]/30 bg-[#FFF1F2] dark:bg-[#E11D48]/15 hover:bg-[#FFE4E6] text-[#E11D48] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3 h-3 shrink-0" />
                              <span>Revoke</span>
                            </button>
                          </div>
                        ) : (
                          <span className="font-mono text-[11px] text-[#4B5563] dark:text-slate-500">Read-only</span>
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
