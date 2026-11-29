import { useEffect, useState } from 'react';
import { Plus, GearSix, Users, CaretDown, CaretRight, CalendarBlank, Check } from '@phosphor-icons/react';
import { supabase, signInWithGoogle } from './supabaseClient';

const statuses = ['Open', 'In progress', 'Blocked', 'Done'];
const kinds = ['Society', 'Small team', 'Club', 'Personal', 'Other'];
const displayName = user => user?.user_metadata?.full_name || user?.email?.split('@')[0] || 'Member';
const formattedDate = value => new Date(`${value}T12:00:00`).toLocaleDateString('en-IN', { day:'numeric', month:'short', year:'numeric' });
const timeLabel = value => new Date(value).toLocaleString('en-IN', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
function check(result) { if (result.error) throw result.error; return result.data; }

export function SharedApp() {
  const [user,setUser] = useState(null), [authLoading,setAuthLoading] = useState(true);
  const [groups,setGroups] = useState([]), [groupId,setGroupId] = useState(''), [invitations,setInvitations] = useState([]);
  const [members,setMembers] = useState([]), [tasks,setTasks] = useState([]), [events,setEvents] = useState([]);
  const [expanded,setExpanded] = useState(''), [search,setSearch] = useState(''), [mine,setMine] = useState(false), [filter,setFilter] = useState('All statuses');
  const [panel,setPanel] = useState(''), [busy,setBusy] = useState(false), [message,setMessage] = useState('');
  const [textSize,setTextSize] = useState(() => localStorage.getItem('task-tracker-text-size') || 'Medium');
  const group = groups.find(item => item.id === groupId);
  const nameById = id => {
    const member = members.find(item => item.id === id);
    if (!member) return id === user?.id ? displayName(user) : 'Member';
    return members.some(item => item.id !== id && item.display_name === member.display_name)
      ? `${member.display_name} · ${member.email}` : member.display_name;
  };

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({data,error}) => { if (mounted) { if(error) setMessage(error.message); setUser(data?.session?.user || null); setAuthLoading(false); } });
    const { data:{ subscription } } = supabase.auth.onAuthStateChange((_event,session) => { if(mounted) { setUser(session?.user || null); setAuthLoading(false); } });
    return () => { mounted = false; subscription.unsubscribe(); };
  }, []);

  async function loadWorkspace(currentUser = user) {
    if (!currentUser) return;
    try {
      check(await supabase.from('profiles').upsert({id:currentUser.id,display_name:displayName(currentUser),email:currentUser.email.toLowerCase()},{onConflict:'id',ignoreDuplicates:true}));
      const [groupRows, inviteRows] = await Promise.all([
        supabase.from('groups').select('id,name,kind,owner_id').order('created_at'),
        supabase.from('group_invitations').select('group_id,email,created_at').eq('email',currentUser.email.toLowerCase())
      ]);
      setGroups(check(groupRows)); setInvitations(check(inviteRows));
      setGroupId(current => groupRows.data?.some(g => g.id === current) ? current : (groupRows.data?.[0]?.id || ''));
    } catch (error) { setMessage(error.message || 'Could not load groups.'); }
  }
  useEffect(() => { if(user) loadWorkspace(user); else { setGroups([]); setGroupId(''); setTasks([]); setEvents([]); } }, [user?.id]);

  async function loadTasks(id = groupId) {
    if (!id) return;
    try {
      const [membership, taskRows] = await Promise.all([
        supabase.from('group_members').select('user_id').eq('group_id',id),
        supabase.from('tasks').select('*').eq('group_id',id).order('created_at',{ascending:false})
      ]);
      const userIds = check(membership).map(row => row.user_id);
      const profiles = userIds.length ? check(await supabase.from('profiles').select('id,display_name,email').in('id',userIds)) : [];
      const taskData = check(taskRows);
      const eventData = taskData.length ? check(await supabase.from('task_events').select('*').in('task_id',taskData.map(t=>t.id)).order('created_at',{ascending:false})) : [];
      setMembers(profiles); setTasks(taskData); setEvents(eventData);
    } catch (error) { setMessage(error.message || 'Could not load tasks.'); }
  }
  useEffect(() => {
    if (!groupId || !user) return;
    loadTasks(groupId);
    const channel = supabase.channel(`task-tracker-${groupId}`)
      .on('postgres_changes',{event:'*',schema:'public',table:'tasks',filter:`group_id=eq.${groupId}`},()=>loadTasks(groupId))
      .on('postgres_changes',{event:'*',schema:'public',table:'task_events'},()=>loadTasks(groupId))
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [groupId,user?.id]);
  useEffect(() => {
    if (groupId && (panel === 'members' || panel === 'new')) loadTasks(groupId);
  }, [panel,groupId]);

  async function act(work) {
    setBusy(true); setMessage('');
    try { await work(); } catch (error) { setMessage(error.message || 'Something went wrong.'); }
    finally { setBusy(false); }
  }
  async function createGroup(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    await act(async()=>{
      const group = check(await supabase.from('groups').insert({name:String(form.get('name')).trim(),kind:form.get('kind'),owner_id:user.id}).select().single());
      check(await supabase.from('group_members').insert({group_id:group.id,user_id:user.id}));
      await loadWorkspace(); setGroupId(group.id); setPanel(''); setMessage('Group created. Invite members by email.');
    });
  }
  async function invite(event) {
    event.preventDefault(); const form = event.currentTarget; const email = String(new FormData(form).get('email')).trim().toLowerCase();
    await act(async()=>{ check(await supabase.from('group_invitations').insert({group_id:groupId,email,invited_by:user.id})); setMessage(`Invitation saved for ${email}. Ask them to sign in with this address.`); form.reset(); });
  }
  async function join(invitation) {
    await act(async()=>{ check(await supabase.from('group_members').insert({group_id:invitation.group_id,user_id:user.id})); check(await supabase.from('group_invitations').delete().eq('group_id',invitation.group_id).eq('email',invitation.email)); await loadWorkspace(); setGroupId(invitation.group_id); setMessage('You joined the group.'); });
  }
  async function createTask(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    await act(async()=>{
      const task = check(await supabase.from('tasks').insert({group_id:groupId,title:String(form.get('title')).trim(),details:String(form.get('details')).trim(),kind:form.get('kind'),assignee_id:form.get('assignee'),creator_id:user.id,deadline:form.get('deadline')}).select().single());
      check(await supabase.from('task_events').insert({task_id:task.id,actor_id:user.id,status:'Open',note:'Created and assigned this task.'}));
      await loadTasks(); setExpanded(task.id); setPanel(''); setMessage('Task created for the group.');
    });
  }
  async function updateStatus(task, status, note='') {
    if (task.status === status && !note.trim()) return;
    await act(async()=>{
      if (task.status !== status) check(await supabase.from('tasks').update({status}).eq('id',task.id).select('id').single());
      if (note.trim()) check(await supabase.from('task_events').insert({task_id:task.id,actor_id:user.id,status,note:note.trim()}));
      await loadTasks(); setPanel(''); setMessage('Update saved.');
    });
  }
  const visible = tasks.filter(t => t.group_id === groupId && (!mine || t.assignee_id === user?.id) && (filter === 'All statuses' || t.status === filter) && `${t.title} ${t.details} ${nameById(t.assignee_id)}`.toLowerCase().includes(search.toLowerCase()));
  if (authLoading) return <main className="shared-entry"><h1>Task Tracker</h1><p>Loading your account…</p></main>;
  if (!user) return <main className="shared-entry"><span className="entry-mark">Task Tracker</span><h1>Keep tasks moving together.</h1><p>Sign in with Google to see your group's tasks, deadlines and updates.</p><button className="primary" onClick={()=>act(signInWithGoogle)} disabled={busy}>Continue with Google</button>{message&&<p role="alert" className="notice">{message}</p>}</main>;
  return <div className={`app shared-app text-${textSize.toLowerCase()}`}><header className="topbar"><span className="brand">Task Tracker</span><select className="group-select" aria-label="Current group" value={groupId} onChange={event=>setGroupId(event.target.value)}><option value="">Choose a group</option>{groups.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select><nav><button onClick={()=>setPanel('members')}><Users size={23}/>Members</button><button onClick={()=>setPanel('settings')}><GearSix size={23}/>Settings</button><button onClick={()=>supabase.auth.signOut()}>Sign out</button></nav></header>
  <main><section className="page-heading"><h1>Tasks and complaints</h1><button className="primary new-task" disabled={!groupId} onClick={()=>setPanel('new')}><Plus size={22}/>New task</button></section>
  {message&&<p role="status" className="notice">{message}</p>}
  {invitations.filter(inv=>!groups.some(g=>g.id===inv.group_id)).map(inv=><div className="invite-banner" key={inv.group_id}><span>You've been invited to a group.</span><button className="primary" disabled={busy} onClick={()=>join(inv)}>Join group</button></div>)}
  {!groupId?<div className="empty"><h2>Start a group</h2><p>Create a group and invite members by their Google account email.</p><button className="primary" onClick={()=>setPanel('group')}>Create group</button></div>:<><section className="toolbar" aria-label="Task filters"><label className="search"><input aria-label="Search tasks" placeholder="Search tasks…" value={search} onChange={e=>setSearch(e.target.value)}/></label><label className="mine"><input type="checkbox" checked={mine} onChange={e=>setMine(e.target.checked)}/>Mine</label><label className="filter"><select aria-label="Filter by status" value={filter} onChange={e=>setFilter(e.target.value)}><option>All statuses</option>{statuses.map(s=><option key={s}>{s}</option>)}</select><CaretDown size={17}/></label><span className="today"><CalendarBlank size={20}/>{group?.kind}</span></section><div className="task-table"><div className="table-head"><span>Task</span><span>Assignee</span><span>Deadline</span><span>Status</span></div>{visible.map(t=><section className="task-group" key={t.id}><div className="task-row"><button className="task-title" onClick={()=>setExpanded(expanded===t.id?'':t.id)} aria-expanded={expanded===t.id}>{expanded===t.id?<CaretDown size={20}/>:<CaretRight size={20}/>}<span>{t.title}</span></button><div className="assignee">{nameById(t.assignee_id)}</div><span className="deadline">{formattedDate(t.deadline)}</span><span className={'status-picker '+t.status.toLowerCase().replaceAll(' ','-')}><select aria-label={`Status for ${t.title}`} value={t.status} disabled={busy || (t.assignee_id!==user.id && t.creator_id!==user.id)} onChange={e=>updateStatus(t,e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select><CaretDown size={17}/></span></div>{expanded===t.id&&<div className="task-detail"><div className="description"><h2>{t.title}</h2><p>{t.details}</p><p>Created by {nameById(t.creator_id)} · Assigned to {nameById(t.assignee_id)}</p><button className="primary" onClick={()=>setPanel(`update:${t.id}`)}>Add update</button></div><div className="history"><h3>Status history</h3><ol>{events.filter(ev=>ev.task_id===t.id).map(ev=><li key={ev.id}><strong>{ev.status}</strong><small>{timeLabel(ev.created_at)} by {nameById(ev.actor_id)}</small><p>{ev.note}</p></li>)}</ol></div><div className="evidence"><h3>Evidence</h3><p className="muted">Shared photo upload is coming next.</p></div></div>}</section>)}{!visible.length&&<div className="empty"><h2>No matching tasks</h2><p>{tasks.length?'Change your filters to see more.':'Create the first task for this group.'}</p></div>}</div></>}
  <footer>Shared group workspace · Google account: {user.email}</footer></main>
  {panel&&<div className="shared-backdrop" onClick={()=>setPanel('')}><section className="shared-panel" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><button className="close" aria-label="Close dialog" onClick={()=>setPanel('')}>×</button>
    {panel==='group'&&<><h2>Create group</h2><form onSubmit={createGroup}><label>Group name<input name="name" required maxLength={60}/></label><label>Group type<select name="kind">{kinds.map(k=><option key={k}>{k}</option>)}</select></label><button className="primary" disabled={busy}>Create group</button></form></>}
    {panel==='members'&&<><h2>{group?.name||'Groups'} members</h2>{group?.owner_id===user.id&&<form onSubmit={invite}><label>Invite by Google account email<input name="email" type="email" required placeholder="person@example.com"/></label><button className="primary" disabled={busy}>Add invitation</button></form>}{members.map(m=><p key={m.id}>{m.display_name} · {m.email}</p>)}{group?.owner_id!==user.id&&<p className="muted">Only the group creator can invite members.</p>}</>}
    {panel==='settings'&&<><h2>Settings</h2><label>Text size<select value={textSize} onChange={e=>{setTextSize(e.target.value);localStorage.setItem('task-tracker-text-size',e.target.value)}}>{['Small','Medium','Large'].map(x=><option key={x}>{x}</option>)}</select></label><p>Signed in as {user.email}</p></>}
    {panel==='new'&&<><h2>New task or complaint</h2><form onSubmit={createTask}><label>Type<select name="kind"><option>Task</option><option>Complaint</option></select></label><label>Title<input name="title" required maxLength={120}/></label><label>Details<textarea name="details" maxLength={2000}/></label><label>Assigned to<select name="assignee" required>{members.map(m=><option key={m.id} value={m.id}>{m.display_name} · {m.email}</option>)}</select></label><label>Deadline<input name="deadline" type="date" required/></label><button className="primary" disabled={busy||!members.length}>Create task</button></form></>}
    {panel.startsWith('update:')&&(()=>{const t=tasks.find(t=>t.id===panel.slice(7));if(!t)return null;const canChange=t.assignee_id===user.id||t.creator_id===user.id;return <><h2>Add update</h2><form onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);updateStatus(t,canChange?data.get('status'):t.status,String(data.get('note')))}}><label>Status<select name="status" defaultValue={t.status} disabled={!canChange}>{statuses.map(s=><option key={s}>{s}</option>)}</select></label><label>Progress note<textarea name="note" required maxLength={2000}/></label><button className="primary" disabled={busy}>Save update</button></form></>})()}
  </section></div>}</div>;
}
