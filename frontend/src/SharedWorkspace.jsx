import { useEffect, useState } from 'react';
import { CalendarBlank, CaretDown, CaretRight, GearSix, Plus, Users } from '@phosphor-icons/react';
import { supabase, signInWithGoogle } from './supabaseClient';
import { MemberPicker } from './MemberPicker';
import { assignmentSummary, groupKinds, memberIdentity, parseInviteEmails, searchMembers, statuses } from './sharedModel';
import './sharedWorkspace.css';

const check = result => { if (result.error) throw result.error; return result.data; };
const displayName = user => user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Member';
const dateLabel = value => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const timeLabel = value => new Date(value).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const initials = name => String(name || '?').split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase();
const allowedImage = file => ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
const extension = file => ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[file.type];

function Avatar({ member, url }) {
  return url ? <img className="directory-avatar" src={url} alt="" />
    : <span className="directory-avatar avatar-fallback" aria-hidden="true">{initials(member?.display_name)}</span>;
}

export function SharedWorkspace() {
  const [user, setUser] = useState(null), [authLoading, setAuthLoading] = useState(true);
  const [groups, setGroups] = useState([]), [groupId, setGroupId] = useState(''), [invitations, setInvitations] = useState([]);
  const [members, setMembers] = useState([]), [pending, setPending] = useState([]), [tasks, setTasks] = useState([]), [assignments, setAssignments] = useState([]);
  const [events, setEvents] = useState([]), [evidence, setEvidence] = useState([]), [avatarUrls, setAvatarUrls] = useState({}), [evidenceUrls, setEvidenceUrls] = useState({});
  const [view, setView] = useState('tasks'), [panel, setPanel] = useState(''), [expanded, setExpanded] = useState('');
  const [search, setSearch] = useState(''), [directorySearch, setDirectorySearch] = useState(''), [mine, setMine] = useState(false), [filter, setFilter] = useState('All statuses');
  const [selected, setSelected] = useState([]), [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const [textSize, setTextSize] = useState(() => localStorage.getItem('task-tracker-text-size') || 'Medium');
  const group = groups.find(item => item.id === groupId);
  const myMembership = members.find(member => member.id === user?.id);
  const isOwner = group?.owner_id === user?.id;
  const canManage = Boolean(isOwner || myMembership?.can_manage_tasks);
  const memberById = id => members.find(member => member.id === id);
  const memberLabel = id => memberIdentity(memberById(id), { includeEmail: canManage });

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
      const [membershipRows, taskRows, invitationRows] = await Promise.all([
        supabase.from('group_members').select('group_id,user_id,flat_label,role_label,can_manage_tasks').eq('group_id', id),
        supabase.from('tasks').select('id,group_id,title,details,kind,creator_id,deadline,created_at').eq('group_id', id).order('created_at', { ascending: false }),
        supabase.from('group_invitations').select('group_id,email,flat_label,role_label,can_manage_tasks').eq('group_id', id),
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
      setTasks(taskData); setAssignments(check(assignmentRows)); setPending(check(invitationRows));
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
        supabase.from('task_events').select('id,task_id,assignment_id,actor_id,status,note,created_at').eq('task_id', taskId).order('created_at', { ascending: false }),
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
      setMessage(`${parsed.valid.length} invitation${parsed.valid.length === 1 ? '' : 's'} saved. Share the app link with the recipients; email delivery is not connected yet.`);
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
    if (!selected.length) { setMessage('Select at least one member.'); return; }
    const values = new FormData(event.currentTarget);
    await act(async () => {
      const id = check(await supabase.rpc('create_group_task', {
        p_group_id: groupId, p_title: String(values.get('title')).trim(), p_details: String(values.get('details') || '').trim(),
        p_kind: values.get('kind'), p_deadline: values.get('deadline'), p_assignees: selected,
      }));
      await loadGroup(); setSelected([]); setExpanded(id); setPanel(''); setView('tasks'); setMessage(`Task assigned to ${selected.length} member${selected.length === 1 ? '' : 's'}.`);
    });
  }
  async function changeStatus(assignment, status, note = '') {
    if (assignment.assignee_id !== user.id) return;
    if (status === assignment.status && !note.trim()) return;
    await act(async () => {
      if (status !== assignment.status) check(await supabase.from('task_assignments').update({ status }).eq('id', assignment.id).select('id').single());
      if (note.trim()) check(await supabase.from('task_events').insert({ task_id: assignment.task_id, assignment_id: assignment.id, actor_id: user.id, status, note: note.trim() }));
      await loadGroup(); await loadTaskDetail(assignment.task_id); setPanel(''); setMessage('Your update was saved.');
    });
  }
  async function reassign(event, assignment) {
    event.preventDefault(); const nextId = new FormData(event.currentTarget).get('member');
    if (nextId === assignment.assignee_id) { setPanel(''); return; }
    await act(async () => {
      check(await supabase.from('task_assignments').update({ assignee_id: nextId }).eq('id', assignment.id).select('id').single());
      await loadGroup(); await loadTaskDetail(assignment.task_id); setPanel(''); setMessage('Task reassigned and status reset to Open.');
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
    const myAssignment = people.find(item => item.assignee_id === user?.id);
    const matchesStatus = filter === 'All statuses' || (mine ? myAssignment?.status === filter : people.some(item => item.status === filter));
    return (!mine || myAssignment) && matchesStatus && `${task.title} ${task.details} ${people.map(item => memberLabel(item.assignee_id)).join(' ')}`.toLowerCase().includes(search.toLowerCase());
  });

  if (authLoading) return <main className="shared-entry"><h1>Task Tracker</h1><p>Loading your account…</p></main>;
  if (!user) return <main className="shared-entry"><span className="entry-mark">Task Tracker</span><h1>Keep tasks moving together.</h1><p>Sign in with Google to see your group's tasks, deadlines and updates.</p><button className="primary" disabled={busy} onClick={() => act(signInWithGoogle)}>Continue with Google</button>{message && <p role="alert" className="notice">{message}</p>}</main>;

  return <div className={`app shared-app workspace-v2 text-${textSize.toLowerCase()}`}>
    <header className="topbar"><span className="brand">Task Tracker</span><select className="group-select" aria-label="Current group" value={groupId} onChange={event => { setGroupId(event.target.value); setExpanded(''); setView('tasks'); }}><option value="">Choose a group</option>{groups.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button className="header-link" onClick={() => setPanel('group')} aria-label="Create a group">+ Group</button><nav><button onClick={() => { setView('members'); setPanel(''); loadGroup(); }}><Users size={20} />Members</button>{isOwner && <button onClick={() => setPanel('group-settings')}>Group settings</button>}<button onClick={() => setPanel('settings')}><GearSix size={20} />Settings</button><button onClick={() => supabase.auth.signOut()}>Sign out</button></nav></header>
    <main>
      {message && <p role="status" className="notice">{message}</p>}
      {invitations.filter(invite => !groups.some(item => item.id === invite.group_id)).map(invite => <div className="invite-banner" key={invite.group_id}><span>You've been invited to a group.</span><button className="primary" disabled={busy} onClick={() => join(invite)}>Join group</button></div>)}
      {!groupId ? <div className="empty"><h1>Start a group</h1><p>Create a group and invite people using their Google account email.</p><button className="primary" onClick={() => setPanel('group')}>Create group</button></div> : view === 'members' ? <>
        <section className="page-heading"><div><h1>Members</h1><p className="muted">{members.length} active · {pending.length} invited</p></div>{isOwner && <button className="primary" onClick={() => setPanel('invite')}><Plus size={20} />Invite members</button>}</section>
        <label className="directory-search">Search members<input aria-label="Search directory" placeholder="Name, flat or email" value={directorySearch} onChange={event => setDirectorySearch(event.target.value)} /></label>
        <div className="directory-list">{searchMembers(members, directorySearch).map(member => <article className="directory-row" key={member.id}>
          <Avatar member={member} url={avatarUrls[member.avatar_path]} /><div className="directory-person"><strong>{member.display_name}</strong><span>{member.flat_label ? `Flat ${member.flat_label}` : 'No flat listed'}{member.role_label ? ` · ${member.role_label}` : ''}{group.owner_id === member.id ? ' · Owner' : ''}</span></div>
          <div className="directory-contact">{member.email && <span>{member.email}</span>}{member.phone && <span>{member.phone}</span>}</div>
          {(canManage || member.id === user.id) && <button className="secondary" onClick={() => setPanel(member.id === user.id ? 'profile' : `member:${member.id}`)}>{member.id === user.id ? 'My profile' : 'Edit'}</button>}
        </article>)}{!searchMembers(members, directorySearch).length && <p className="muted">No members match that search.</p>}</div>
        {canManage && pending.length > 0 && <section className="pending-list"><h2>Pending invitations</h2>{pending.map(invite => <p key={invite.email}>{invite.email}{invite.flat_label ? ` · Flat ${invite.flat_label}` : ''}</p>)}</section>}
        <button className="text-action" onClick={() => setView('tasks')}>← Back to tasks</button>
      </> : <>
        <section className="page-heading"><h1>Tasks and complaints</h1>{canManage && <button className="primary new-task" onClick={() => { setSelected([]); setPanel('new'); }}><Plus size={21} />New task</button>}</section>
        <section className="toolbar" aria-label="Task filters"><label className="search"><input aria-label="Search tasks" placeholder="Search tasks…" value={search} onChange={event => setSearch(event.target.value)} /></label><label className="mine"><input type="checkbox" checked={mine} onChange={event => setMine(event.target.checked)} />Mine</label><label className="filter"><select aria-label="Filter by status" value={filter} onChange={event => setFilter(event.target.value)}><option>All statuses</option>{statuses.map(status => <option key={status}>{status}</option>)}</select><CaretDown size={17} /></label><span className="today"><CalendarBlank size={20} />{group?.kind}</span></section>
        <div className="task-table"><div className="table-head"><span>Task</span><span>Assignees</span><span>Deadline</span><span>Status</span></div>{visibleTasks.map(task => {
          const people = assignments.filter(item => item.task_id === task.id);
          const summary = assignmentSummary(people, user.id);
          return <section className="task-group" key={task.id}><div className="task-row"><button className="task-title" aria-expanded={expanded === task.id} onClick={() => setExpanded(expanded === task.id ? '' : task.id)}>{expanded === task.id ? <CaretDown size={19} /> : <CaretRight size={19} />}<span>{task.title}</span></button><span className="assignee">{people.length === 1 ? memberLabel(people[0].assignee_id) : `${people.length} members`}</span><span className="deadline">{dateLabel(task.deadline)}</span><div className="assignment-cell">{people.length > 1 && <span className="aggregate-status">{summary.label}</span>}{summary.mine ? <span className={`status-picker ${summary.mine.status.toLowerCase().replaceAll(' ', '-')}`}><select aria-label={`My status for ${task.title}`} value={summary.mine.status} disabled={busy} onChange={event => changeStatus(summary.mine, event.target.value)}>{statuses.map(status => <option key={status}>{status}</option>)}</select><CaretDown size={16} /></span> : people.length === 1 ? <span className={`read-status ${people[0].status.toLowerCase().replaceAll(' ', '-')}`}>{people[0].status}</span> : null}</div></div>
            {expanded === task.id && <div className="task-detail"><div className="description"><h2>{task.title}</h2><p>{task.details || 'No details added.'}</p><p>Created by {memberLabel(task.creator_id)} · {people.length} assignee{people.length === 1 ? '' : 's'}</p>{summary.mine && <button className="primary" onClick={() => setPanel(`update:${summary.mine.id}`)}>Add progress update</button>}</div><div className="assignment-detail"><h3>Members</h3>{people.map(item => <div className="assignment-person" key={item.id}><span>{memberLabel(item.assignee_id)}</span><strong>{item.status}</strong>{canManage && <button className="text-action" onClick={() => setPanel(`reassign:${item.id}`)}>Reassign</button>}</div>)}</div><div className="history"><h3>Update history</h3><ol>{events.filter(item => item.task_id === task.id).map(item => <li key={item.id}><strong>{item.status}</strong><small>{timeLabel(item.created_at)} by {memberLabel(item.actor_id)}</small><p>{item.note}</p></li>)}</ol></div><div className="evidence"><h3>Evidence</h3>{evidence.map(item => <a className="evidence-photo" key={item.id} href={evidenceUrls[item.storage_path]} target="_blank" rel="noreferrer"><img src={evidenceUrls[item.storage_path]} alt={`Evidence uploaded for ${task.title}`} /><span>{item.file_name}</span></a>)}{!evidence.length && <p className="muted">No photos added yet.</p>}{(summary.mine || canManage) && <label className="attach">Add photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => uploadEvidence(event, task)} /></label>}<small>JPG, PNG or WebP · up to 10 MB</small></div></div>}</section>;
        })}{!visibleTasks.length && <div className="empty"><h2>No matching tasks</h2><p>{tasks.length ? 'Change the filters to see more.' : 'Create the first task for this group.'}</p></div>}</div>
      </>}
      <footer>Shared group workspace · Signed in as {user.email}</footer>
    </main>
    {panel && <div className="shared-backdrop" onClick={() => setPanel('')}><section className="shared-panel" role="dialog" aria-modal="true" aria-label="Task Tracker dialog" onClick={event => event.stopPropagation()}><button className="close" aria-label="Close dialog" onClick={() => setPanel('')}>×</button>{message && <p role="status" className="notice">{message}</p>}
      {panel === 'group' && <><h2>Create group</h2><form onSubmit={createGroup}><label>Group name<input name="name" required maxLength={60} /></label><label>Group type<select name="kind">{groupKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label><button className="primary" disabled={busy}>Create group</button></form></>}
      {panel === 'group-settings' && <><h2>Group settings</h2><form onSubmit={event => { event.preventDefault(); const values = new FormData(event.currentTarget); act(async () => { check(await supabase.from('groups').update({ name: String(values.get('name')).trim(), kind: values.get('kind') }).eq('id', groupId)); await loadWorkspace(); setPanel(''); setMessage('Group settings saved.'); }); }}><label>Group name<input name="name" required maxLength={60} defaultValue={group.name} /></label><label>Group type<select name="kind" defaultValue={group.kind}>{groupKinds.map(kind => <option key={kind}>{kind}</option>)}</select></label><button className="primary" disabled={busy}>Save group</button></form></>}
      {panel === 'invite' && <><h2>Invite members</h2><p className="muted">Enter one Google account email per line. For one person, you can also set their flat, title, and task-management access.</p><form onSubmit={invite}><label>Email addresses<textarea name="emails" required placeholder="person@example.com" /></label><label>Flat number, optional<input name="flat" maxLength={24} placeholder="A-104" /></label><label>Role or title, optional<input name="role" maxLength={60} placeholder="Secretary" /></label><label className="checkbox-line"><input name="canManage" type="checkbox" />Can create and assign tasks</label><button className="primary" disabled={busy}>Save invitations</button></form><p className="muted">Invitations are saved here. They do not send email yet.</p></>}
      {panel.startsWith('member:') && (() => { const member = memberById(panel.slice(7)); return member && <><h2>Edit member</h2><p>{memberIdentity(member)}</p><form onSubmit={event => saveMember(event, member)}><label>Flat number<input name="flat" maxLength={24} defaultValue={member.flat_label} /></label><label>Role or title<input name="role" maxLength={60} defaultValue={member.role_label} /></label>{isOwner && <label className="checkbox-line"><input name="canManage" type="checkbox" defaultChecked={member.can_manage_tasks} />Can create and assign tasks</label>}<button className="primary" disabled={busy}>Save member</button></form></>; })()}
      {panel === 'profile' && <><h2>My profile</h2><form onSubmit={saveProfile}><label>Full name<input name="name" required maxLength={100} defaultValue={myMembership?.display_name || displayName(user)} /></label><label>Phone number, optional<input name="phone" type="tel" maxLength={32} defaultValue={myMembership?.phone || ''} /></label><p className="muted">Your email comes from Google: {user.email}</p><button className="primary" disabled={busy}>Save profile</button></form><label className="attach">Upload profile photo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={uploadProfilePhoto} /></label><small>JPG, PNG or WebP · up to 2 MB</small></>}
      {panel === 'settings' && <><h2>Settings</h2><label>Text size<select value={textSize} onChange={event => { setTextSize(event.target.value); localStorage.setItem('task-tracker-text-size', event.target.value); }}>{['Small', 'Medium', 'Large'].map(size => <option key={size}>{size}</option>)}</select></label><button className="secondary" onClick={() => setPanel('profile')}>Edit my profile</button><p>Signed in as {user.email}</p><p className="muted">Email reminders are not connected yet.</p></>}
      {panel === 'new' && <><h2>New task or complaint</h2><form onSubmit={createTask}><label>Type<select name="kind"><option>Task</option><option>Complaint</option></select></label><label>Title<input name="title" required maxLength={120} /></label><label>Details<textarea name="details" maxLength={2000} /></label><label>Deadline<input name="deadline" type="date" required /></label><MemberPicker members={members} selected={selected} onChange={setSelected} /><button className="primary" disabled={busy || !selected.length}>Create for {selected.length} member{selected.length === 1 ? '' : 's'}</button></form></>}
      {panel.startsWith('update:') && (() => { const item = assignments.find(value => value.id === panel.slice(7)); return item && item.assignee_id === user.id && <><h2>Add progress update</h2><form onSubmit={event => { event.preventDefault(); const values = new FormData(event.currentTarget); changeStatus(item, values.get('status'), String(values.get('note'))); }}><label>Status<select name="status" defaultValue={item.status}>{statuses.map(status => <option key={status}>{status}</option>)}</select></label><label>What changed?<textarea name="note" required maxLength={2000} /></label><button className="primary" disabled={busy}>Save update</button></form></>; })()}
      {panel.startsWith('reassign:') && (() => { const item = assignments.find(value => value.id === panel.slice(9)); const available = members.filter(member => member.id === item?.assignee_id || !assignments.some(other => other.task_id === item?.task_id && other.assignee_id === member.id)); return item && canManage && <><h2>Reassign task</h2><p>Current assignee: {memberLabel(item.assignee_id)}</p><form onSubmit={event => reassign(event, item)}><label>New assignee<select name="member" defaultValue={item.assignee_id}>{available.map(member => <option key={member.id} value={member.id}>{memberIdentity(member)}</option>)}</select></label><p className="muted">The change will appear in history. The new assignee starts at Open.</p><button className="primary" disabled={busy}>Save reassignment</button></form></>; })()}
    </section></div>}
  </div>;
}
