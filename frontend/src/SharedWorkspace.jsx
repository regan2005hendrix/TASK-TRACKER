import { useEffect, useState } from 'react';
import { CalendarBlank, CaretDown, CaretRight, GearSix, Plus, Users } from '@phosphor-icons/react';
import { supabase, signInWithGoogle } from './supabaseClient';
import { MemberPicker } from './MemberPicker';
import { InstallAppSection, useInstallApp } from './InstallApp';
import { assignmentSummary, groupKinds, memberIdentity, parseInviteEmails, searchMembers, statuses } from './sharedModel';
import './sharedWorkspace.css';

const check = result => { if (result.error) throw result.error; return result.data; };
const displayName = user => user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Member';
const dateLabel = value => value ? new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'No deadline';
const meetingLabel = task => {
  if (!task.meeting_start_at || !task.meeting_end_at) return dateLabel(task.deadline);
  const start = new Date(task.meeting_start_at), end = new Date(task.meeting_end_at);
  const date = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  const time = value => value.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true });
  return `${date} · ${time(start)}–${time(end)}`;
};
const timeLabel = value => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const initials = name => String(name || '?').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const allowedImage = file => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
const extension = file => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[file.type];
const invitationEmail = (invite, groupName) => {
  const subject = `Join ${groupName} on Task Tracker`;
  const body = `You have been invited to ${groupName} on Task Tracker. Open ${window.location.origin}/ and sign in with this Google account: ${invite.email}. Then choose Join group. If Google says access is blocked, ask the group owner to add your address as a test user.`;
  return `mailto:${encodeURIComponent(invite.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};
const allDone = people => people.length > 0 && people.every(item => item.status === 'Done');
const awaitingReporter = (task, people) => task.kind === 'Complaint' && allDone(people) && !task.complaint_confirmed_at;
const archived = (task, people) => allDone(people) && !awaitingReporter(task, people);

function Avatar({ member, url }) {
  return url ? <img className="directory-avatar" src={url} alt="" />
    : <span className="directory-avatar avatar-fallback" aria-hidden="true">{initials(member?.display_name)}</span>;
}

export function SharedWorkspace() {
  const installApp = useInstallApp();
  const [user, setUser] = useState(null), [authLoading, setAuthLoading] = useState(true);
  const [groups, setGroups] = useState([]), [groupId, setGroupId] = useState(''), [invitations, setInvitations] = useState([]);
  const [members, setMembers] = useState([]), [pending, setPending] = useState([]), [tasks, setTasks] = useState([]), [assignments, setAssignments] = useState([]);
  const [roleRequests, setRoleRequests] = useState([]);
  const [emailSettings, setEmailSettings] = useState(null);
  const [events, setEvents] = useState([]), [evidence, setEvidence] = useState([]), [avatarUrls, setAvatarUrls] = useState({}), [evidenceUrls, setEvidenceUrls] = useState({});
  const [view, setView] = useState('tasks'), [panel, setPanel] = useState(''), [expanded, setExpanded] = useState('');
  const [search, setSearch] = useState(''), [directorySearch, setDirectorySearch] = useState(''), [mine, setMine] = useState(false), [filter, setFilter] = useState('All statuses'), [listMode, setListMode] = useState('active');
  const [selected, setSelected] = useState([]), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [additionalAssignees, setAdditionalAssignees] = useState([]);
  const [draftKind, setDraftKind] = useState('Task');
  const [textSize, setTextSize] = useState(() => localStorage.getItem('task-tracker-text-size') || 'Medium');
  const group = groups.find(item => item.id === groupId);
  const myMembership = members.find(member => member.id === user?.id);
  const isOwner = group?.owner_id === user?.id;
  const canManage = Boolean(isOwner || myMembership?.can_manage_tasks);
  const memberById = id => members.find(member => member.id === id);
  const memberLabel = id => memberIdentity(memberById(id), { includePhone: canManage || id === user?.id });

  useEffect(() => {
    if (!message) return undefined;
    const timeout = window.setTimeout(() => setMessage(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [message]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (mounted) { if (error) setMessage(error.message); setUser(data?.session?.user || null); setAuthLoading(false); }
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (mounted) { setUser(session?.user || null); setAuthLoading(false); }
    });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  async function loadWorkspace(currentUser = user) {
    if (!currentUser) return;
    try {
      check(await supabase.from('profiles').upsert({ id: currentUser.id, display_name: displayName(currentUser), email: currentUser.email.toLowerCase() }, { onConflict: 'id', ignoreDuplicates: true }));
      check(await supabase.from('member_contacts').upsert({ user_id: currentUser.id, email: currentUser.email.toLowerCase() }, { onConflict: 'user_id', ignoreDuplicates: true }));
      const [groupRows, inviteRows] = await Promise.all([
        supabase.from('groups').select('id,name,kind,owner_id').order('created_at'),
        supabase.from('group_invitations').select('group_id,email,created_at').eq('email', currentUser.email.toLowerCase()),
      ]);
      const loaded = check(groupRows);
      setGroups(loaded); setInvitations(check(inviteRows));
      setGroupId(current => loaded.some(item => item.id === current) ? current : (loaded[0]?.id || ''));
    } catch (error) { setMessage(error.message || 'Could not load your groups.'); }
  }

  async function loadGroup(id = groupId) {
    if (!id) return;
    try {
      const [membershipRows, taskRows, invitationRows, roleRequestRows, emailSettingsRows] = await Promise.all([
        supabase.from('group_members').select('group_id,user_id,flat_label,role_label,can_manage_tasks').eq('group_id', id),
        supabase.from('tasks').select('id,group_id,title,details,kind,creator_id,deadline,meeting_start_at,meeting_end_at,complaint_confirmed_at,created_at').eq('group_id', id).order('created_at', { ascending: false }),
        supabase.from('group_invitations').select('group_id,email,flat_label,role_label,can_manage_tasks').eq('group_id', id),
        supabase.from('role_requests').select('id,group_id,member_id,requested_role,wants_task_management,status,created_at,reviewed_at').eq('group_id', id).order('created_at', { ascending: false }),
        supabase.from('group_email_settings').select('group_id,enabled,quiet_start,quiet_end,time_zone').eq('group_id', id).maybeSingle(),
      ]);
      const membership = check(membershipRows), taskData = check(taskRows);
      const ids = membership.map(item => item.user_id);
      const [profileRows, contactRows, assignmentRows] = await Promise.all([
        ids.length ? supabase.from('profiles').select('id,display_name,avatar_path').in('id', ids) : Promise.resolve({ data: [], error: null }),
        ids.length ? supabase.from('member_contacts').select('user_id,email,phone').in('user_id', ids) : Promise.resolve({ data: [], error: null }),
        supabase.from('task_assignments').select('id,task_id,group_id,assignee_id,status,created_at,updated_at').eq('group_id', id),
      ]);
      const profiles = check(profileRows), contacts = check(contactRows);
      setMembers(membership.map(item => ({
        id: item.user_id, ...item,
        ...profiles.find(profile => profile.id === item.user_id),
        ...contacts.find(contact => contact.user_id === item.user_id),
      })));
      setTasks(taskData); setAssignments(check(assignmentRows)); setPending(check(invitationRows)); setRoleRequests(check(roleRequestRows)); setEmailSettings(check(emailSettingsRows));
      const paths = profiles.map(profile => profile.avatar_path).filter(Boolean);
      if (paths.length) {
        const signed = check(await supabase.storage.from('profile-photos').createSignedUrls(paths, 3600));
        setAvatarUrls(Object.fromEntries(signed.filter(item => item.signedUrl).map(item => [item.path, item.signedUrl])));
      } else setAvatarUrls({});
    } catch (error) { setMessage(error.message || 'Could not load this group.'); }
  }

  async function loadTaskDetail(taskId = expanded) {
    if (!taskId) return;
    try {
      const [eventRows, evidenceRows] = await Promise.all([
        supabase.from('task_events').select('id,task_id,assignment_id,actor_id,status,note,event_type,created_at').eq('task_id', taskId).order('created_at', { ascending: false }),
        supabase.from('task_evidence').select('id,task_id,uploader_id,storage_path,file_name,created_at').eq('task_id', taskId).order('created_at', { ascending: false }),
      ]);
      setEvents(check(eventRows));
      const photos = check(evidenceRows);
      setEvidence(photos);
      if (photos.length) {
        const signed = check(await supabase.storage.from('task-evidence').createSignedUrls(photos.map(item => item.storage_path), 3600));
        setEvidenceUrls(Object.fromEntries(signed.filter(item => item.signedUrl).map(item => [item.path, item.signedUrl])));
      } else setEvidenceUrls({});
    } catch (error) { setMessage(error.message || 'Could not load task details.'); }
  }

  useEffect(() => { if (user) loadWorkspace(user); else { setGroups([]); setGroupId(''); setMembers([]); setTasks([]); } }, [user?.id]);
  useEffect(() => {
    if (!groupId || !user) return;
    loadGroup(groupId);
    const channel = supabase.channel(`workspace-${groupId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `group_id=eq.${groupId}` }, () => loadGroup(groupId))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_assignments', filter: `group_id=eq.${groupId}` }, () => { loadGroup(groupId); if (expanded) loadTaskDetail(expanded); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_events' }, () => { if (expanded) loadTaskDetail(expanded); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'task_evidence', filter: `group_id=eq.${groupId}` }, () => { if (expanded) loadTaskDetail(expanded); })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'group_members', filter: `group_id=eq.${groupId}` }, () => loadGroup(groupId))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'role_requests', filter: `group_id=eq.${groupId}` }, () => loadGroup(groupId))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [groupId, user?.id, expanded]);
  useEffect(() => { if (expanded) loadTaskDetail(expanded); else { setEvents([]); setEvidence([]); } }, [expanded]);

  async function act(work) {
    setBusy(true); setMessage('');
    try { await work(); } catch (error) { setMessage(error.message || 'Something went wrong.'); }
    finally { setBusy(false); }
  }
  async function createGroup(event) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    await act(async () => {
      const created = check(await supabase.from('groups').insert({ name: String(values.get('name')).trim(), kind: values.get('kind'), owner_id: user.id }).select().single());
      check(await supabase.from('group_members').insert({ group_id: created.id, user_id: user.id }));
      await loadWorkspace(); setGroupId(created.id); setPanel(''); setView('tasks'); setMessage('Group created. Invite its members next.');
    });
  }
  async function join(invitation) {
    await act(async () => {
      check(await supabase.from('group_members').insert({ group_id: invitation.group_id, user_id: user.id }));
      check(await supabase.from('group_invitations').delete().eq('group_id', invitation.group_id).eq('email', invitation.email));
      await loadWorkspace(); setGroupId(invitation.group_id); setMessage('You joined the group.');
    });
  }
  async function invite(event) {
    event.preventDefault(); const form = event.currentTarget, values = new FormData(form);
    const parsed = parseInviteEmails(String(values.get('emails')), [...pending.map(item => item.email), ...members.map(item => item.email).filter(Boolean)]);
    if (parsed.invalid.length) { setMessage(`Check these email addresses: ${parsed.invalid.join(', ')}`); return; }
    if (!parsed.valid.length) { setMessage('Enter a new email address to invite.'); return; }
    const flat = String(values.get('flat') || '').trim(), role = String(values.get('role') || '').trim();
    const canManageTasks = values.get('canManage') === 'on';
    if (parsed.valid.length > 1 && (flat || role || canManageTasks)) {
      setMessage('Add a flat, title or management access to one invitation at a time.'); return;
    }
    await act(async () => {
      check(await supabase.from('group_invitations').insert(parsed.valid.map(email => ({ group_id: groupId, email, invited_by: user.id, flat_label: flat, role_label: role, can_manage_tasks: canManageTasks }))));
      form.reset(); await loadGroup();
      setMessage(`${parsed.valid.length} invitation${parsed.valid.length === 1 ? '' : 's'} saved. Open the email draft beside each pending invitation and send it from your mail app.`);
    });
  }
  async function saveMember(event, member) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    await act(async () => {
      const patch = { flat_label: String(values.get('flat') || '').trim(), role_label: String(values.get('role') || '').trim() };
      if (isOwner) patch.can_manage_tasks = values.get('canManage') === 'on';
      check(await supabase.from('group_members').update(patch).eq('group_id', groupId).eq('user_id', member.id));
      await loadGroup(); setPanel(''); setMessage('Member details saved.');
    });
  }
  async function requestRole(event) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    await act(async () => {
      check(await supabase.rpc('submit_role_request', {
        p_group_id: groupId, p_role: String(values.get('role') || '').trim(),
        p_wants_task_management: values.get('canManage') === 'on',
      }));
      await loadGroup(); setMessage('Role request sent to the group owner and task managers in the app.');
    });
  }
  async function reviewRole(request, approve) {
    await act(async () => {
      check(await supabase.rpc('review_role_request', { p_request_id: request.id, p_approve: approve }));
      await loadGroup(); setMessage(approve ? 'Role request approved.' : 'Role request declined.');
    });
  }
  async function saveProfile(event) {
    event.preventDefault(); const values = new FormData(event.currentTarget);
    await act(async () => {
      check(await supabase.from('profiles').update({ display_name: String(values.get('name')).trim() }).eq('id', user.id));
      check(await supabase.from('member_contacts').update({ phone: String(values.get('phone') || '').trim() }).eq('user_id', user.id));
      await loadGroup(); setPanel(''); setMessage('Profile saved.');
    });
  }
  async function uploadProfilePhoto(event) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (!allowedImage(file) || file.size > 2 * 1024 * 1024) { setMessage('Choose a JPG, PNG or WebP profile photo up to 2 MB.'); return; }
    await act(async () => {
      const path = `${user.id}/${crypto.randomUUID()}.${extension(file)}`;
      check(await supabase.storage.from('profile-photos').upload(path, file, { contentType: file.type, upsert: false }));
      try { check(await supabase.from('profiles').update({ avatar_path: path }).eq('id', user.id)); }
      catch (error) { await supabase.storage.from('profile-photos').remove([path]); throw error; }
      await loadGroup(); setMessage('Profile photo updated.');
    });
  }
  async function createTask(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    if (canManage && !selected.length) { setMessage('Select at least one member.'); return; }
    await act(async () => {
      const title = String(values.get('title')).trim(), details = String(values.get('details') || '').trim();
      const kind = canManage ? values.get('kind') : 'Complaint';
      const deadline = kind === 'Meeting' ? values.get('meeting_date') : values.get('deadline') || null;
      let id;
      if (kind === 'Meeting') {
        const start = new Date(`${deadline}T${values.get('start_time')}:00`);
        const end = new Date(`${deadline}T${values.get('end_time')}:00`);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
          setMessage('Choose an end time after the start time.'); return;
        }
        id = check(await supabase.rpc('create_group_meeting', {
          p_group_id: groupId, p_title: title, p_details: details, p_meeting_date: deadline,
          p_start_at: start.toISOString(), p_end_at: end.toISOString(), p_assignees: selected,
        }));
      } else if (canManage) {
        id = check(await supabase.rpc('create_group_task', { p_group_id: groupId, p_title: title, p_details: details, p_kind: kind, p_deadline: deadline, p_assignees: selected }));
      } else {
        id = check(await supabase.rpc('submit_group_complaint', { p_group_id: groupId, p_title: title, p_details: details, p_deadline: deadline }));
      }
      await loadGroup(); setSelected([]); setExpanded(id); setPanel(''); setView('tasks');
      setMessage(kind === 'Meeting' ? `Meeting scheduled for ${selected.length} member${selected.length === 1 ? '' : 's'}.` : canManage ? `Task assigned to ${selected.length} member${selected.length === 1 ? '' : 's'}.` : 'Complaint submitted to the group owner.');
    });
  }
  async function changeStatus(assignment, status, note = '') {
    if (assignment.assignee_id !== user.id) return;
    if (status === assignment.status && !note.trim()) return;
    await act(async () => {
      if (status !== assignment.status) check(await supabase.from('task_assignments').update({ status }).eq('id', assignment.id).select('id').single());
      if (note.trim()) check(await supabase.from('task_events').insert({ task_id: assignment.task_id, assignment_id: assignment.id, actor_id: user.id, status, note: note.trim(), event_type: 'note' }));
      await loadGroup(); await loadTaskDetail(assignment.task_id); setPanel(''); setMessage('Your update was saved.');
      if (status === 'Done') {
        try {
          const session = check(await supabase.auth.getSession()).session;
          const response = await fetch('/api/slack/completed', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ assignmentId: assignment.id }),
          });
          if (response.status === 503 && group?.name === 'Slack') setMessage('Task saved, but Slack integration is not connected yet.');
          else if (!response.ok && response.status !== 503) setMessage('Task saved, but its Slack completion reply could not be sent.');
        } catch { setMessage('Task saved, but its Slack completion reply could not be sent.'); }
      }
    });
  }
  async function postNote(event, taskId) {
    event.preventDefault();
    const note = String(new FormData(event.currentTarget).get('note') || '').trim();
    const people = assignments.filter(item => item.task_id === taskId);
    const assignment = people.find(item => item.assignee_id === user.id) || people[0];
    if (!assignment || !note) return;
    await act(async () => {
      check(await supabase.from('task_events').insert({ task_id: taskId, assignment_id: assignment.id, actor_id: user.id, status: assignment.status, note, event_type: 'note' }));
      await loadTaskDetail(taskId); setPanel(''); setMessage('Your note is visible to people who can access this task.');
    });
  }
  async function reassign(event, assignment) {
    event.preventDefault(); const nextId = new FormData(event.currentTarget).get('member');
    if (!nextId || nextId === assignment.assignee_id) { setPanel(''); return; }
    await act(async () => {
      check(await supabase.from('task_assignments').update({ assignee_id: nextId }).eq('id', assignment.id).select('id').single());
      await loadGroup(); await loadTaskDetail(assignment.task_id); setPanel(''); setMessage('Task reassigned and status reset to Open.');
    });
  }
  async function addAssignees(event, taskId) {
    event.preventDefault();
    const available = new Set(members.filter(member => !assignments.some(item => item.task_id === taskId && item.assignee_id === member.id)).map(member => member.id));
    const assignees = additionalAssignees.filter(id => available.has(id));
    if (!assignees.length) { setMessage('Select a member who is not already assigned.'); return; }
    await act(async () => {
      check(await supabase.from('task_assignments').insert(assignees.map(assignee_id => ({ task_id: taskId, group_id: groupId, assignee_id }))));
      await loadGroup(); await loadTaskDetail(taskId);
      setAdditionalAssignees([]); setPanel(''); setListMode('active'); setFilter('All statuses'); setMine(false); setSearch(''); setExpanded(taskId);
      setMessage(`${assignees.length} member${assignees.length === 1 ? '' : 's'} added to this task.`);
    });
  }
  async function reviewComplaint(taskId, confirm, note = '') {
    await act(async () => {
      check(await supabase.rpc('review_complaint', { p_task_id: taskId, p_confirm: confirm, p_note: note.trim() }));
      await loadGroup(); await loadTaskDetail(taskId);
      setPanel(''); setListMode(confirm ? 'history' : 'active'); setExpanded(taskId);
      setMessage(confirm ? 'Complaint confirmed and moved to Task history.' : 'Complaint reopened. The assignee has been notified if group email is enabled.');
    });
  }
  async function uploadEvidence(event, task) {
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (!allowedImage(file) || file.size > 10 * 1024 * 1024) { setMessage('Choose a JPG, PNG or WebP evidence photo up to 10 MB.'); return; }
    await act(async () => {
      const path = `${groupId}/${task.id}/${user.id}/${crypto.randomUUID()}.${extension(file)}`;
      check(await supabase.storage.from('task-evidence').upload(path, file, { contentType: file.type, upsert: false }));
      try { check(await supabase.from('task_evidence').insert({ task_id: task.id, group_id: groupId, uploader_id: user.id, storage_path: path, file_name: file.name.slice(0, 180), file_size: file.size })); }
      catch (error) { await supabase.storage.from('task-evidence').remove([path]); throw error; }
      await loadTaskDetail(task.id); setMessage('Evidence photo added to the shared task.');
    });
  }

  const visibleTasks = tasks.filter(task => {
    const people = assignments.filter(item => item.task_id === task.id);
    const isMyComplaint = task.kind === 'Complaint' && task.creator_id === user?.id;
    if (!canManage && !isMyComplaint && !people.some(item => item.assignee_id === user?.id)) return false;
    const complete = archived(task, people);
    if (complete !== (listMode === 'history')) return false;
    const myAssignment = people.find(item => item.assignee_id === user?.id);
    const matchesStatus = filter === 'All statuses' || (mine && myAssignment ? myAssignment.status === filter : people.some(item => item.status === filter));
    return (!mine || myAssignment || isMyComplaint) && matchesStatus && `${task.title} ${task.details} ${people.map(item => memberLabel(item.assignee_id)).join(' ')}`.toLowerCase().includes(search.toLowerCase());
  }).sort((a, b) => listMode === 'active' ? (a.deadline || '9999-12-31').localeCompare(b.deadline || '9999-12-31') : (b.created_at || '').localeCompare(a.created_at || ''));
  const completedCount = tasks.filter(task => {
    const people = assignments.filter(item => item.task_id === task.id);
    if (!canManage && !(task.kind === 'Complaint' && task.creator_id === user?.id)
      && !people.some(item => item.assignee_id === user?.id)) return false;
    return archived(task, people);
  }).length;
  const myRoleRequests = roleRequests.filter(item => item.member_id === user?.id);
  const pendingRoleRequest = myRoleRequests.find(item => item.status === 'Pending');
  const recentRoleRequestCount = myRoleRequests.filter(item => new Date(item.created_at).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000).length;

  if (authLoading) return <main className="shared-entry"><h1>Task Tracker</h1><p>Loading your account…</p></main>;
  if (!user) return <main className="shared-entry"><span className="entry-mark">Task Tracker</span><h1>Keep tasks moving together.</h1><p>Sign in with Google to see your group's tasks, deadlines and updates.</p><button className="primary" disabled={busy} onClick={() => act(signInWithGoogle)}>Continue with Google</button>{message && <p role="alert" className="notice">{message}</p>}</main>;

  return <div className={`app shared-app workspace-v2 text-${textSize.toLowerCase()}`}>
    <header className="topbar"><span className="brand">Task Tracker</span><select className="group-select" aria-label="Current group" value={groupId} onChange={event => { const next = event.target.value; if (next === '__create__') { setPanel('group'); return; } if (next === '__group_settings__') { setPanel('group-settings'); return; } setGroupId(next); setExpanded(''); setView('tasks'); setListMode('active'); }}><option value="">Choose a group</option>{groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}<option value="__create__">+ Create a group</option>{isOwner && <option value="__group_settings__">Group settings</option>}</select><nav><button onClick={() => { setView('members'); setPanel(''); loadGroup(); }}><Users size={20} />Members</button><button onClick={() => setPanel('settings')}><GearSix size={20} />Settings</button><button className="profile-trigger" onClick={() => setPanel('profile')}><Avatar member={myMembership || { display_name: displayName(user) }} url={avatarUrls[myMembership?.avatar_path]} /><span>Profile</span></button></nav></header>
    <main>
      {message && <p role="status" className="notice">{message}</p>}
      {invitations.filter(invite => !groups.some(item => item.id === invite.group_id)).map(invite => <div className="invite-banner" key={invite.group_id}><span>You've been invited to a group.</span><button className="primary" disabled={busy} onClick={() => join(invite)}>Join group</button></div>)}
      {!groupId ? <div className="empty"><h1>{invitations.length ? 'Your invitation is ready' : 'Start a group'}</h1><p>{invitations.length ? 'Tap Join group above. Then you can see your assigned work and submit a complaint from your phone.' : 'Open the group menu above and choose “Create a group”, then invite people using their Google account email.'}</p></div> : view === 'members' ? <>
        <button className="member-back" aria-label="Back to tasks" onClick={() => setView('tasks')}>← Back to tasks</button>
        <section className="page-heading"><div><h1>Members</h1><p className="muted">{members.length} active · {pending.length} invited</p></div>{isOwner && <button className="primary" onClick={() => setPanel('invite')}><Plus size={20} />Invite members</button>}</section>
        <label className="directory-search">Search members<input aria-label="Search directory" placeholder="Name, flat or phone" value={directorySearch} onChange={event => setDirectorySearch(event.target.value)} /></label>
        <div className="directory-list">{searchMembers(members, directorySearch).map(member => <article className="directory-row" key={member.id}>
          <Avatar member={member} url={avatarUrls[member.avatar_path]} /><div className="directory-person"><strong>{member.display_name || 'Member'}</strong><span>{member.role_label || 'No title'}{member.flat_label ? ` · ${member.flat_label}` : ''}</span></div>
          <div className="directory-contact">{member.phone ? <span>{member.phone}</span> : <span className="muted">Phone not provided</span>}{canManage && <button className="secondary" onClick={() => setPanel(`member:${member.id}`)}>Edit role and access</button>}</div>
        </article>)}{!searchMembers(members, directorySearch).length && <p className="muted">No members match that search.</p>}</div>
        {canManage && pending.length > 0 && <section className="pending-list"><h2>Pending invitations</h2><p className="muted">Saved invitations do not send automatically. Open each draft and press Send in your email app.</p>{pending.map(invite => <div className="pending-invite" key={invite.email}><span>{invite.email}{invite.flat_label ? ` · Flat ${invite.flat_label}` : ''}</span><a className="secondary" href={invitationEmail(invite, group.name)}>Open email draft</a></div>)}</section>}
      </> : <>
        <section className="page-heading"><h1>Tasks and complaints</h1><button className="primary new-task" onClick={() => { setSelected([]); setDraftKind('Task'); setMessage(''); setPanel('new'); }}><Plus size={21} />{canManage ? 'New task' : 'New complaint'}</button></section>
        <section className="toolbar" aria-label="Task filters"><label className="search"><input aria-label="Search tasks" placeholder="Search tasks…" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="mine"><input type="checkbox" checked={mine} onChange={event => setMine(event.target.checked)} />Mine</label><label className="filter"><select aria-label="Filter by status" value={filter} onChange={event => setFilter(event.target.value)}><option>All statuses</option>{statuses.map(status => <option key={status}>{status}</option>)}</select><CaretDown size={17} /></label><button className="history-toggle" aria-label={listMode === 'active' ? 'Task history' : 'Active tasks'} aria-pressed={listMode === 'history'} onClick={() => { setListMode(listMode === 'active' ? 'history' : 'active'); setFilter('All statuses'); setExpanded(''); }}>{listMode === 'active' ? `Task history (${completedCount})` : 'Active tasks'}</button><span className="today"><CalendarBlank size={20} />{group?.kind}</span></section>
        <div className="task-table"><div className="table-head"><span>Task</span><span>Assignees</span><span>Due / schedule</span><span>Status</span></div>{visibleTasks.map(task => {
          const people = assignments.filter(item => item.task_id === task.id);
          const summary = assignmentSummary(people, user.id);
          return <section className="task-group" key={task.id}><div className="task-row"><button className="task-title" aria-label={task.title} aria-expanded={expanded === task.id} onClick={() => setExpanded(expanded === task.id ? '' : task.id)}>{expanded === task.id ? <CaretDown size={19} /> : <CaretRight size={19} />}<span>{task.title}</span><small className="task-kind">{task.kind}</small>{awaitingReporter(task, people) && <small className="review-badge">Waiting for reporter</small>}</button><span className="assignee">{people.length === 1 ? memberLabel(people[0].assignee_id) : `${people.length} members`}</span><span className="deadline">{task.kind === 'Meeting' ? meetingLabel(task) : dateLabel(task.deadline)}</span><div className="assignment-cell">{people.length > 1 && <span className="aggregate-status">{summary.label}</span>}{summary.mine ? <span className={`status-picker ${summary.mine.status.toLowerCase().replaceAll(' ', '-')}`}><select aria-label={`My status for ${task.title}`} value={summary.mine.status} disabled={busy} onChange={event => event.target.value === '__reassign__' ? setPanel(`reassign:${summary.mine.id}`) : changeStatus(summary.mine, event.target.value)}>{statuses.map(status => <option key={status}>{status}</option>)}<option value="__reassign__">Reassign…</option></select><CaretDown size={16} /></span> : people.length === 1 ? <span className={`read-status ${people[0].status.toLowerCase().replaceAll(' ', '-')}`}>{people[0].status}</span> : null}{canManage && !summary.mine && people.length > 0 && <button className="reassign-shortcut" onClick={() => setPanel(people.length === 1 ? `reassign:${people[0].id}` : `pick-reassign:${task.id}`)}>Reassign…</button>}</div></div>
            {expanded === task.id && <div className="task-detail">
              <div className="description"><h2>{task.title}</h2><p>{task.details || 'No details added.'}</p>{task.kind === 'Meeting' && <p className="meeting-detail"><strong>Meeting schedule</strong><br />{meetingLabel(task)}<br /><small>Shown in your local time zone.</small></p>}<p>Created by {memberLabel(task.creator_id)} · {people.length} assignee{people.length === 1 ? '' : 's'}</p>{awaitingReporter(task, people) && <div className="complaint-review"><strong>Waiting for the reporter to confirm the fix</strong><p>The assigned work is Done. The person who submitted this complaint can confirm it or reopen it with a reason.</p>{task.creator_id === user.id && <div className="review-actions"><button className="primary" disabled={busy} onClick={() => reviewComplaint(task.id, true)}>Confirm fixed</button><button className="secondary" disabled={busy} onClick={() => setPanel(`reopen:${task.id}`)}>Still not fixed</button></div>}</div>}{task.kind === 'Complaint' && task.complaint_confirmed_at && <div className="complaint-review"><strong>Reporter confirmed fixed</strong>{task.creator_id === user.id && <div className="review-actions"><button className="secondary" disabled={busy} onClick={() => setPanel(`reopen:${task.id}`)}>Reopen complaint</button></div>}</div>}{summary.mine && <div className="detail-actions"><button className="primary" onClick={() => setPanel(`update:${summary.mine.id}`)}>Update my status</button></div>}</div>
              <div className="assignment-detail"><h3>Members</h3>{people.map(item => <div className="assignment-person" key={item.id}><span>{memberLabel(item.assignee_id)}</span><strong>{item.status}</strong>{(canManage || item.assignee_id === user.id) && <button className="text-action" onClick={() => setPanel(`reassign:${item.id}`)}>Reassign</button>}</div>)}{canManage && members.some(member => !people.some(item => item.assignee_id === member.id)) && <button className="secondary add-assignee" onClick={() => { setAdditionalAssignees([]); setPanel(`add-assignee:${task.id}`); }}>Add assignee</button>}</div>
              <div className="history"><h3>Update history</h3><ol>{events.filter(item => item.task_id === task.id && item.event_type !== 'note').map(item => <li key={item.id}><strong>{item.status}</strong><small>{timeLabel(item.created_at)} by {memberLabel(item.actor_id)}</small><p>{item.note}</p></li>)}</ol></div>
              <div className="evidence"><h3>Evidence</h3>{evidence.map(item => <a className="evidence-photo" key={item.id} href={evidenceUrls[item.storage_path]} target="_blank" rel="noreferrer"><img src={evidenceUrls[item.storage_path]} alt={`Evidence uploaded for ${task.title}`} /><span>{item.file_name}</span></a>)}{!evidence.length && <p className="muted">No photos added yet.</p>}{(summary.mine || canManage || (task.kind === 'Complaint' && task.creator_id === user.id)) && <label className="attach">Add photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => uploadEvidence(event, task)} /></label>}<small>JPG, PNG or WebP · up to 10 MB</small><div className="evidence-notes"><button className="secondary" onClick={() => setPanel(`note:${task.id}`)}>Leave a note</button><h4>Notes</h4>{events.filter(item => item.task_id === task.id && item.event_type === 'note').map(item => <article className="shared-note" key={item.id}><p>{item.note}</p><small>{timeLabel(item.created_at)} · {memberLabel(item.actor_id)}</small></article>)}{!events.some(item => item.task_id === task.id && item.event_type === 'note') && <p className="muted">No notes yet.</p>}<small>Visible only to people who can access this task.</small></div></div>
            </div>}</section>;
        })}{!visibleTasks.length && <div className="empty"><h2>{listMode === 'history' ? 'No completed tasks yet' : 'No active tasks'}</h2><p>{listMode === 'history' ? 'Tasks appear here when all assignees are Done and a complaint reporter confirms the fix.' : tasks.length ? 'Try changing the filters, or open Task history for completed work.' : canManage ? 'Create the first task for this group.' : 'Submit the first complaint for this group.'}</p></div>}</div>
      </>}
      <footer>Shared group workspace · {myMembership?.display_name || displayName(user)}</footer>
    </main>
    {panel && <div className="shared-backdrop" onClick={() => setPanel('')}><section className="shared-panel" role="dialog" aria-modal="true" aria-label="Task Tracker dialog" onClick={event => event.stopPropagation()}><button className="close" aria-label="Close dialog" onClick={() => setPanel('')}>×</button>{message && <p role="status" className="notice">{message}</p>}
      {panel === 'group' && <><h2>Create group</h2><form onSubmit={createGroup}><label>Group name<input name="name" required maxLength={60} /></label><label>Group type<select name="kind">{groupKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label><button className="primary" disabled={busy}>Create group</button></form></>}
      {panel === 'group-settings' && <><h2>Group settings</h2><form onSubmit={event => { event.preventDefault(); const values = new FormData(event.currentTarget); act(async () => { check(await supabase.from('groups').update({ name: String(values.get('name')).trim(), kind: values.get('kind') }).eq('id', groupId)); check(await supabase.from('group_email_settings').upsert({ group_id: groupId, enabled: values.get('email_enabled') === 'on', quiet_start: values.get('quiet_start'), quiet_end: values.get('quiet_end'), time_zone: values.get('time_zone') }, { onConflict: 'group_id' })); await loadWorkspace(); await loadGroup(); setPanel(''); setMessage('Group settings saved.'); }); }}><label>Group name<input name="name" required maxLength={60} defaultValue={group.name} /></label><label>Group type<select name="kind" defaultValue={group.kind}>{groupKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label><h3>Email pilot</h3><p className="muted">Assignment, due-tomorrow and overdue messages are sent from the connected Task Tracker Gmail account. A member's update stops reminders for that assignment.</p><label className="checkbox-line"><input type="checkbox" name="email_enabled" defaultChecked={emailSettings?.enabled || false} />Send email notifications for this group</label><div className="meeting-time-fields"><label>Quiet hours start<input name="quiet_start" type="time" required defaultValue={emailSettings?.quiet_start?.slice(0, 5) || '20:00'} /></label><label>Quiet hours end<input name="quiet_end" type="time" required defaultValue={emailSettings?.quiet_end?.slice(0, 5) || '08:00'} /></label></div><label>Time zone<select name="time_zone" defaultValue={emailSettings?.time_zone || 'Asia/Kolkata'}><option value="Asia/Kolkata">India (Asia/Kolkata)</option><option value="UTC">UTC</option></select></label><small className="muted">Enable only after the Gmail sender has been connected and tested. Personal Gmail has a daily recipient limit.</small><button className="primary" disabled={busy}>Save group</button></form></>}
      {panel === 'invite' && <><h2>Invite members</h2><p className="muted">Enter one Google account email per line. For one person, you can also set their flat, title, and task-management access.</p><form onSubmit={invite}><label>Email addresses<textarea name="emails" required placeholder="person@example.com" /></label><label>Flat / building location, optional<input name="flat" maxLength={80} placeholder="07 Building C Wing, 109 Floor" /></label><label>Role or title, optional<input name="role" maxLength={60} placeholder="Secretary" /></label><label className="checkbox-line"><input name="canManage" type="checkbox" />Can create and assign tasks</label><button className="primary" disabled={busy}>Save invitations</button></form><p className="muted">After saving, open an email draft in Members and send it from your mail app. Automatic email delivery is not configured.</p></>}
      {panel.startsWith('member:') && (() => { const member = memberById(panel.slice(7)); return member && <><h2>Edit member</h2><p>{memberIdentity(member)}</p>{member.email && <p className="muted">Account email: {member.email}</p>}<form onSubmit={event => saveMember(event, member)}><label>Flat / building location<input name="flat" maxLength={80} defaultValue={member.flat_label} /></label><label>Role or title<input name="role" maxLength={60} defaultValue={member.role_label} /></label>{isOwner && <label className="checkbox-line"><input name="canManage" type="checkbox" defaultChecked={member.can_manage_tasks} />Can create and assign tasks</label>}<button className="primary" disabled={busy}>Save member</button></form></>; })()}
      {panel === 'profile' && <><h2>My profile</h2><form onSubmit={saveProfile}><label>Full name<input name="name" required maxLength={100} defaultValue={myMembership?.display_name || displayName(user)} /></label><label>Phone number, optional<input name="phone" type="tel" maxLength={32} defaultValue={myMembership?.phone || ''} /></label><p className="muted">Your Google account: {user.email}</p><button className="primary" disabled={busy}>Save profile</button></form><label className="attach">Upload profile photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadProfilePhoto} /></label><small>JPG, PNG or WebP · up to 2 MB</small>
        {myMembership && <section className="profile-roles"><h3>Role requests</h3>{!isOwner && (pendingRoleRequest ? <p className="muted">You have a pending role request for {pendingRoleRequest.requested_role}. Wait for a review before sending another.</p> : recentRoleRequestCount >= 3 ? <p className="muted">You have sent 3 role requests in the last 7 days. You can request another after the oldest one is more than 7 days old.</p> : <form onSubmit={requestRole}><label>Request a role or title<input name="role" required maxLength={60} defaultValue={myMembership.role_label || ''} placeholder="Secretary, Electrician, Resident…" /></label><label className="checkbox-line"><input name="canManage" type="checkbox" />Request permission to create and assign tasks</label><button className="secondary" disabled={busy}>Send role request</button><p className="muted">The owner or a task manager can review your title. Only the owner can grant task-management access. Up to 3 requests every 7 days.</p></form>)}{canManage && roleRequests.filter(item => item.status === 'Pending').map(request => <div className="settings-role-row" key={request.id}><span><strong>{memberIdentity(memberById(request.member_id), { includePhone: false })}</strong><small>Wants: {request.requested_role}{request.wants_task_management ? ' · Task-management access' : ''}</small></span>{request.wants_task_management && !isOwner ? <small>Owner review required</small> : <div className="role-actions"><button className="secondary" disabled={busy} onClick={() => reviewRole(request, true)}>Approve</button><button className="secondary" disabled={busy} onClick={() => reviewRole(request, false)}>Decline</button></div>}</div>)}{!roleRequests.some(item => item.status === 'Pending') && <p className="muted">No pending requests.</p>}</section>}
        <button className="secondary signout-action" onClick={() => supabase.auth.signOut()}>Sign out</button></>}
      {panel === 'settings' && <><h2>Settings</h2><label>Text size<select value={textSize} onChange={event => { setTextSize(event.target.value); localStorage.setItem('task-tracker-text-size', event.target.value); }}>{['Small', 'Medium', 'Large'].map(size => <option key={size}>{size}</option>)}</select></label><InstallAppSection {...installApp} /><p className="muted">Group owners configure email and quiet hours in Group settings.</p></>}
      {panel === 'new' && <><h2>{canManage ? 'New task, complaint or meeting' : 'New complaint'}</h2>{!canManage && <p className="muted">Your complaint goes to the group owner. They can assign someone to handle it.</p>}<form onSubmit={createTask}>
        {canManage && <label>Type<select name="kind" value={draftKind} onChange={event => setDraftKind(event.target.value)}><option>Task</option><option>Complaint</option><option>Meeting</option></select></label>}
        <label>Title<input name="title" required maxLength={120} /></label><label>Details<textarea name="details" maxLength={2000} /></label>
        {canManage && draftKind === 'Meeting' ? <><label>Meeting date<input name="meeting_date" type="date" required /></label><div className="meeting-time-fields"><label>Start time<input name="start_time" type="time" required /></label><label>End time<input name="end_time" type="time" required /></label></div><small className="muted">Choose start and end times in your device's local time zone.</small></> : <label>{canManage ? 'Deadline' : 'Requested date, optional'}<input name="deadline" type="date" required={canManage} /></label>}
        {canManage && <MemberPicker members={members} selected={selected} onChange={setSelected} />}<button className="primary" disabled={busy || (canManage && !selected.length)}>{canManage ? `${draftKind === 'Meeting' ? 'Schedule' : 'Create'} for ${selected.length} member${selected.length === 1 ? '' : 's'}` : 'Submit complaint'}</button>
      </form></>}
      {panel.startsWith('update:') && (() => { const item = assignments.find(value => value.id === panel.slice(7)); return item && item.assignee_id === user.id && <><h2>Add progress update</h2><form onSubmit={event => { event.preventDefault(); const values = new FormData(event.currentTarget); changeStatus(item, values.get('status'), String(values.get('note'))); }}><label>Status<select name="status" defaultValue={item.status}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label><label>What changed?<textarea name="note" required maxLength={2000} /></label><button className="primary" disabled={busy}>Save update</button></form></>; })()}
      {panel.startsWith('note:') && <><h2>Leave a note</h2><p className="muted">People with access to this task can read the note in Evidence.</p><form onSubmit={event => postNote(event, panel.slice(5))}><label>Note<textarea name="note" required maxLength={2000} placeholder="An electrician needs to check the wire…" /></label><button className="primary" disabled={busy}>Post note</button></form></>}
      {panel.startsWith('reopen:') && (() => { const task = tasks.find(item => item.id === panel.slice(7)); return task?.kind === 'Complaint' && task.creator_id === user.id && <><h2>Still not fixed?</h2><p className="muted">Tell the assignee what remains. This reopens the complaint and keeps the earlier updates.</p><form onSubmit={event => { event.preventDefault(); reviewComplaint(task.id, false, String(new FormData(event.currentTarget).get('reason') || '')); }}><label>What is still wrong?<textarea name="reason" required maxLength={2000} /></label><button className="primary" disabled={busy}>Reopen complaint</button></form></>; })()}
      {panel.startsWith('add-assignee:') && (() => { const taskId = panel.slice(13); const available = members.filter(member => !assignments.some(item => item.task_id === taskId && item.assignee_id === member.id)); return canManage && tasks.some(task => task.id === taskId) && <><h2>Add assignee</h2><p className="muted">Keep the existing assignees and add the people needed now. New assignees start at Open.</p>{available.length ? <form onSubmit={event => addAssignees(event, taskId)}><MemberPicker members={available} selected={additionalAssignees} onChange={setAdditionalAssignees} /><button className="primary" disabled={busy || !additionalAssignees.length}>Add {additionalAssignees.length} member{additionalAssignees.length === 1 ? '' : 's'}</button></form> : <p className="muted">Every group member is already assigned.</p>}</>; })()}
      {panel.startsWith('pick-reassign:') && (() => { const people = assignments.filter(item => item.task_id === panel.slice(14)); return <><h2>Choose an assignee to reassign</h2><p className="muted">Select whose assignment should move to another member.</p><div className="reassign-choices">{people.map(item => <button className="secondary" key={item.id} onClick={() => setPanel(`reassign:${item.id}`)}>{memberLabel(item.assignee_id)} · {item.status}</button>)}</div></>; })()}
      {panel.startsWith('reassign:') && (() => { const item = assignments.find(value => value.id === panel.slice(9)); const available = members.filter(member => member.id !== item?.assignee_id && !assignments.some(other => other.task_id === item?.task_id && other.assignee_id === member.id)); return item && (canManage || item.assignee_id === user.id) && <><h2>Reassign task</h2><p>Current assignee: {memberLabel(item.assignee_id)}</p>{available.length ? <form onSubmit={event => reassign(event, item)}><label>New assignee<select name="member" required defaultValue=""><option value="" disabled>Select a member</option>{available.map(member => <option key={member.id} value={member.id}>{memberIdentity(member)}</option>)}</select></label><p className="muted">The new assignee starts at Open. This handoff stays in the task history.</p><button className="primary" disabled={busy}>Save reassignment</button></form> : <p className="muted">Every other member is already assigned to this task.</p>}</>; })()}
    </section></div>}
  </div>;
}
