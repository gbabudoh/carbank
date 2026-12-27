import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { api, dayTime, useApi } from '../api';
import type { Role } from '../api';
import { Chip, Dialog, Initials, List, Loaded, PageTitle, Table, useMe } from '../ui';

const ROLES: Record<Role, [string, string]> = {
  OWNER: ['Owner', 'everything, including staff'],
  MANAGER: ['Manager', 'everything except staff'],
  SUPPORT: ['Support', 'check and remove cars, look up users'],
  FINANCE: ['Finance', 'income, payments and users'],
};

const RoleField = ({ value }: { value?: Role }) => (
  <label className="field">
    Role
    <select name="role" defaultValue={value ?? 'SUPPORT'}>
      {Object.entries(ROLES).map(([key, [name, can]]) => <option key={key} value={key}>{name}: {can}</option>)}
    </select>
  </label>
);

interface StaffRow {
  id: string; fullName: string; email: string; role: Role; lastLoginAt: string | null;
  status: 'active' | 'invited' | 'disabled';
}
type Task = { kind: 'add' } | { kind: 'role' | 'reset' | 'disable'; staff: StaffRow };

export function Staff() {
  const me = useMe();
  const query = useApi<{ rows: StaffRow[] }>('/staff');
  const [task, setTask] = useState<Task | null>(null);
  const [issued, setIssued] = useState<{ name: string; password: string } | null>(null);
  const done = () => { setTask(null); query.reload(); };
  const issue = async (name: string, path: string, body: unknown) => {
    const { temporaryPassword } = await api<{ temporaryPassword: string }>(path, body);
    setIssued({ name, password: temporaryPassword });
    done();
  };

  return (
    <>
      <PageTitle title="Staff" note="People who can use this dashboard. App users cannot sign in here.">
        <button className="btn primary" onClick={() => setTask({ kind: 'add' })}><UserPlus size={17} aria-hidden />Add staff</button>
      </PageTitle>
      {issued && (
        <div className="notice good" role="status">
          <p>Temporary password for <strong>{issued.name}</strong>: <code>{issued.password}</code></p>
          <p>Give it to them privately. It is shown only once, and they will choose their own when they sign in.</p>
          <button className="btn" onClick={() => setIssued(null)}>I have saved it</button>
        </div>
      )}
      <Loaded query={query}>
        {({ rows }) => (
          <section className="card flush">
            <Table
              rows={rows} empty=""
              columns={[
                { label: 'Name', cell: (s) => <span className="pictured"><Initials name={s.fullName} /><span className="stack">{s.fullName}<small>{s.email}</small></span></span> },
                { label: 'Role', cell: (s) => ROLES[s.role][0] },
                { label: 'Last sign-in', cell: (s) => (s.lastLoginAt ? dayTime(s.lastLoginAt) : 'Never') },
                {
                  label: 'Status',
                  cell: (s) => (s.status === 'active' ? <Chip tone="good">Active</Chip>
                    : s.status === 'invited' ? <Chip tone="warn">Not signed in yet</Chip>
                    : <Chip tone="quiet">Turned off</Chip>),
                },
                {
                  label: 'Actions',
                  cell: (s) => (s.id === me.id ? 'You' : (
                    <span className="row-actions">
                      <button className="link" onClick={() => setTask({ kind: 'role', staff: s })}>Change role</button>
                      <button className="link" onClick={() => setTask({ kind: 'reset', staff: s })}>
                        {s.status === 'disabled' ? 'Turn on' : 'Reset sign-in'}
                      </button>
                      {s.status !== 'disabled' && (
                        <button className="link bad" onClick={() => setTask({ kind: 'disable', staff: s })}>Turn off</button>
                      )}
                    </span>
                  )),
                },
              ]}
            />
          </section>
        )}
      </Loaded>
      {task?.kind === 'add' && (
        <Dialog
          title="Add staff" submit="Add staff" onClose={() => setTask(null)}
          onSubmit={(f) => issue(String(f.get('fullName')), '/staff', Object.fromEntries(f))}
        >
          <label className="field">Full name<input name="fullName" required minLength={2} maxLength={80} autoFocus /></label>
          <label className="field">Email<input name="email" type="email" required /></label>
          <RoleField />
        </Dialog>
      )}
      {task?.kind === 'role' && (
        <Dialog
          title={`Change role for ${task.staff.fullName}`} submit="Save role" onClose={() => setTask(null)}
          onSubmit={async (f) => { await api(`/staff/${task.staff.id}/role`, { role: f.get('role') }); done(); }}
        >
          <RoleField value={task.staff.role} />
        </Dialog>
      )}
      {task?.kind === 'reset' && (
        <Dialog
          title={`${task.staff.status === 'disabled' ? 'Turn on' : 'Reset sign-in for'} ${task.staff.fullName}?`}
          submit="Get temporary password" onClose={() => setTask(null)}
          onSubmit={() => issue(task.staff.fullName, `/staff/${task.staff.id}/reset`, {})}
        >
          <p>They will get a new temporary password and set up their authenticator app again. Use this for a lost phone or a forgotten password.</p>
        </Dialog>
      )}
      {task?.kind === 'disable' && (
        <Dialog
          title={`Turn off ${task.staff.fullName}'s account?`} submit="Turn off" danger onClose={() => setTask(null)}
          onSubmit={async () => { await api(`/staff/${task.staff.id}/disable`, {}); done(); }}
        >
          <p>They will be signed out at once and cannot sign in again until you turn them back on.</p>
        </Dialog>
      )}
    </>
  );
}

interface LogRow {
  id: string; staffName: string; action: string; targetLabel: string | null;
  reason: string | null; ip: string | null; createdAt: string;
}

export function Log() {
  return (
    <>
      <PageTitle title="Activity log" note="What staff did, and when. Entries cannot be edited here." />
      <List<LogRow>
        path="/log" search="Search staff, action, car or user" empty="Nothing found."
        columns={[
          { label: 'When', cell: (l) => dayTime(l.createdAt) },
          { label: 'Staff', cell: (l) => l.staffName },
          { label: 'Action', cell: (l) => <span className="stack">{l.action}{l.reason && <small>{l.reason}</small>}</span> },
          { label: 'About', cell: (l) => l.targetLabel ?? '' },
          { label: 'Address', cell: (l) => l.ip ?? '' },
        ]}
      />
    </>
  );
}
