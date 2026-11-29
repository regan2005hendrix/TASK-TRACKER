import { useState } from 'react';
import { memberIdentity, searchMembers } from './sharedModel';

export function MemberPicker({ members, selected, onChange }) {
  const [query, setQuery] = useState('');
  const matches = searchMembers(members, query);
  const selectedIds = new Set(selected);
  const select = ids => onChange([...new Set([...selected, ...ids])]);
  const toggle = id => onChange(selectedIds.has(id) ? selected.filter(value => value !== id) : [...selected, id]);

  return <fieldset className="member-picker">
    <legend>Assign to members</legend>
    <p className="picker-count">{selected.length} of {members.length} selected</p>
    <input aria-label="Search members to assign" placeholder="Search name, flat or email" value={query} onChange={event => setQuery(event.target.value)} />
    <div className="picker-actions">
      {query && <button type="button" onClick={() => select(matches.map(member => member.id))}>Select all {matches.length} matching</button>}
      <button type="button" onClick={() => select(members.map(member => member.id))}>Select all {members.length} members</button>
      <button type="button" onClick={() => onChange([])} disabled={!selected.length}>Clear all</button>
    </div>
    <div className="picker-list">
      {matches.map(member => <label className="picker-option" key={member.id}>
        <input type="checkbox" checked={selectedIds.has(member.id)} onChange={() => toggle(member.id)} />
        <span><strong>{member.display_name}</strong><small>{member.flat_label ? `Flat ${member.flat_label} · ` : ''}{member.email || 'Email not available'}{member.role_label ? ` · ${member.role_label}` : ''}</small></span>
      </label>)}
      {!matches.length && <p className="muted">No members match your search.</p>}
    </div>
    {selected.length > 0 && <p className="picker-preview">Selected: {selected.slice(0, 3).map(id => memberIdentity(members.find(member => member.id === id))).join('; ')}{selected.length > 3 ? `; and ${selected.length - 3} more` : ''}</p>}
  </fieldset>;
}
