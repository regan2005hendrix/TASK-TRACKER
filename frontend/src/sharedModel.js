export const statuses = ['Open', 'In progress', 'Blocked', 'Done'];
export const groupKinds = ['Society', 'Small team', 'Club', 'Personal', 'Other'];

export function memberName(member) {
  return member?.display_name?.trim() || 'Member';
}

export function memberIdentity(member, { includePhone = true } = {}) {
  if (!member) return 'Member';
  const name = `${memberName(member)}${member.flat_label ? ` (${member.flat_label})` : ''}`;
  return [name, includePhone && member.phone].filter(Boolean).join(' · ');
}

export function searchMembers(members, query) {
  const needle = query.trim().toLocaleLowerCase();
  const sorted = [...members].sort((a, b) =>
    memberName(a).localeCompare(memberName(b)) ||
    (a.flat_label || '').localeCompare(b.flat_label || '') ||
    (a.email || '').localeCompare(b.email || ''));
  if (!needle) return sorted;
  return sorted.filter(member => [member.display_name, member.flat_label, member.email, member.phone, member.role_label]
    .some(value => String(value || '').toLocaleLowerCase().includes(needle)));
}

export function assignmentSummary(assignments, userId) {
  const done = assignments.filter(item => item.status === 'Done').length;
  const mine = assignments.find(item => item.assignee_id === userId);
  return { count: assignments.length, done, mine, label: `${done} of ${assignments.length} Done` };
}

export function parseInviteEmails(input, existing = []) {
  const tokens = input.split(/[\n,;]+/).map(value => value.trim().toLowerCase()).filter(Boolean);
  const seen = new Set(existing.map(value => value.toLowerCase()));
  const valid = [], invalid = [], duplicate = [];
  for (const email of tokens) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid.push(email);
    else if (seen.has(email)) duplicate.push(email);
    else { seen.add(email); valid.push(email); }
  }
  return { valid, invalid, duplicate };
}
