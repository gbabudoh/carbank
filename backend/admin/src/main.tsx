import { StrictMode, useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  Banknote, CarFront, History, LayoutDashboard, ListChecks, LogOut, Moon, ShieldCheck, Sun, Users as UsersIcon,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { SIGNED_OUT, api } from './api';
import type { Me, Permission } from './api';
import { useTheme } from './theme';
import { Initials, MeContext, PageTitle } from './ui';
import Search from './Search';
import SignIn from './pages/SignIn';
import Overview from './pages/Overview';
import Payments from './pages/Payments';
import Review from './pages/Review';
import { CarPage, Cars } from './pages/Cars';
import { UserPage, Users } from './pages/Users';
import { Log, Staff } from './pages/Staff';
import './styles.css';

const NAV: { to: string; label: string; icon: LucideIcon; needs?: Permission }[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard },
  { to: '/review', label: 'Review', icon: ListChecks, needs: 'cars.moderate' },
  { to: '/cars', label: 'Cars', icon: CarFront, needs: 'cars.view' },
  { to: '/users', label: 'Users', icon: UsersIcon, needs: 'users.view' },
  { to: '/payments', label: 'Payments', icon: Banknote, needs: 'money.view' },
  { to: '/staff', label: 'Staff', icon: ShieldCheck, needs: 'staff.manage' },
  { to: '/log', label: 'Activity log', icon: History, needs: 'log.view' },
];

function Shell({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const [theme, flipTheme] = useTheme();
  const [toCheck, setToCheck] = useState(0);
  const can = (needs?: Permission) => !needs || me.permissions.includes(needs);

  const recount = useCallback(() => {
    api<{ toCheck: number }>('/counts').then((c) => setToCheck(c.toCheck), () => {});
  }, []);
  // On moving between pages, never on a timer: that would keep a forgotten tab signed in
  const { pathname } = useLocation();
  useEffect(recount, [recount, pathname]);

  return (
    <div className="shell">
      <aside>
        <div className="brand"><img src="/admin/car.png" alt="" />CarBank Admin</div>
        <nav aria-label="Main">
          {NAV.filter((n) => can(n.needs)).map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <Icon size={18} aria-hidden />{label}
              {to === '/review' && toCheck > 0 && <span className="count" aria-label={`${toCheck} to check`}>{toCheck}</span>}
            </NavLink>
          ))}
        </nav>
      </aside>
      <div className="body">
        <header className="topbar">
          <Search />
          <span className="spacer" />
          <button className="icon-btn" onClick={flipTheme} aria-label={theme === 'dark' ? 'Use light colours' : 'Use dark colours'}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="who">
            <Initials name={me.fullName} />
            <span className="stack"><b>{me.fullName}</b><small>{me.role[0] + me.role.slice(1).toLowerCase()}</small></span>
          </div>
          <button className="icon-btn" onClick={onSignOut} aria-label="Sign out"><LogOut size={18} /></button>
        </header>
        <main>
          <Routes>
            <Route index element={<Overview />} />
            {can('cars.moderate') && <Route path="review" element={<Review onChange={recount} />} />}
            {can('cars.view') && <Route path="cars" element={<Cars onChange={recount} />} />}
            {can('cars.view') && <Route path="cars/:id" element={<CarPage onChange={recount} />} />}
            {can('users.view') && <Route path="users" element={<Users />} />}
            {can('users.view') && <Route path="users/:id" element={<UserPage />} />}
            {can('money.view') && <Route path="payments" element={<Payments />} />}
            {can('staff.manage') && <Route path="staff" element={<Staff />} />}
            {can('log.view') && <Route path="log" element={<Log />} />}
            <Route path="index.html" element={<Navigate to="/" replace />} />
            <Route path="*" element={<PageTitle title="Page not found" note="It may not exist, or your role may not include it." />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}

function App() {
  // undefined while we find out, null when signed out
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    const signedOut = () => setMe(null);
    window.addEventListener(SIGNED_OUT, signedOut);
    api<{ staff: Me }>('/me').then(({ staff }) => setMe(staff), signedOut);
    return () => window.removeEventListener(SIGNED_OUT, signedOut);
  }, []);

  if (me === undefined) return null;
  if (me === null) return <SignIn onSignedIn={setMe} />;
  const signOut = () => { api('/auth/logout', {}).catch(() => {}).then(() => setMe(null)); };
  return <MeContext value={me}><Shell me={me} onSignOut={signOut} /></MeContext>;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter basename="/admin"><App /></BrowserRouter></StrictMode>
);
