import type { ReactNode } from 'react'
import { NavLink, Navigate, Outlet, Route, Routes } from 'react-router-dom'
import { CalendarIcon, ChartIcon, GearIcon, TargetIcon, TrophyIcon } from './components/Icons'
import { CalendarPage } from './pages/CalendarPage'
import { SettingsPage } from './pages/SettingsPage'
import { GameFormPage } from './pages/games/GameForm'
import { GameStatsPage } from './pages/games/GameStatsPage'
import { GamesPage } from './pages/games/GamesPage'
import { ExercisesPage } from './pages/training/ExercisesPage'
import { TrainingEditor } from './pages/training/TrainingEditor'
import { TrainingStatsPage } from './pages/training/TrainingStatsPage'
import { TrainingsPage } from './pages/training/TrainingsPage'
import { YearEntriesPage } from './pages/year/YearEntriesPage'
import { YearStatsPage } from './pages/year/YearStatsPage'

const MAIN_TABS: { to: string; label: string; icon: ReactNode }[] = [
  { to: '/kalender', label: 'Kalender', icon: <CalendarIcon /> },
  { to: '/training', label: 'Training', icon: <TargetIcon /> },
  { to: '/spiele', label: 'Spiele', icon: <TrophyIcon /> },
  { to: '/jahr', label: 'Jahresübersicht', icon: <ChartIcon /> },
]

function navClass({ isActive }: { isActive: boolean }) {
  return `navlink${isActive ? ' active' : ''}`
}

function subClass({ isActive }: { isActive: boolean }) {
  return `subtab${isActive ? ' active' : ''}`
}

function Shell() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" aria-hidden="true" />
          Oche
        </div>
        <nav className="mainnav" aria-label="Hauptbereiche">
          {MAIN_TABS.map((t) => (
            <NavLink key={t.to} to={t.to} className={navClass}>
              {t.icon}
              <span>{t.label}</span>
            </NavLink>
          ))}
        </nav>
        <NavLink
          to="/einstellungen"
          className={({ isActive }) => `settings-link${isActive ? ' active' : ''}`}
          aria-label="Einstellungen"
          title="Einstellungen"
        >
          <GearIcon />
        </NavLink>
      </header>
      <main className="content">
        <Outlet />
      </main>
    </div>
  )
}

function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h1 className="page-title">{title}</h1>
      {children}
    </>
  )
}

function SubTabs({ title, tabs }: { title: string; tabs: { to: string; label: string }[] }) {
  return (
    <>
      <h1 className="page-title">{title}</h1>
      <nav className="subtabs" aria-label={`${title}: Bereiche`}>
        {tabs.map((t) => (
          <NavLink key={t.to} to={t.to} className={subClass}>
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  )
}

export default function App() {
  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<Navigate to="/kalender" replace />} />
        <Route
          path="kalender"
          element={
            <Page title="Diese Woche">
              <CalendarPage />
            </Page>
          }
        />
        <Route
          path="training"
          element={
            <SubTabs
              title="Training"
              tabs={[
                { to: 'trainings', label: 'Trainings' },
                { to: 'uebungen', label: 'Übungen' },
                { to: 'statistik', label: 'Statistiken' },
              ]}
            />
          }
        >
          <Route index element={<Navigate to="trainings" replace />} />
          <Route path="trainings" element={<TrainingsPage />} />
          <Route path="trainings/neu" element={<TrainingEditor />} />
          <Route path="trainings/:planId" element={<TrainingEditor />} />
          <Route path="uebungen" element={<ExercisesPage />} />
          <Route path="statistik" element={<TrainingStatsPage />} />
        </Route>
        <Route
          path="spiele"
          element={
            <SubTabs
              title="Spiele"
              tabs={[
                { to: 'liste', label: 'Spiele' },
                { to: 'statistik', label: 'Statistiken' },
              ]}
            />
          }
        >
          <Route index element={<Navigate to="liste" replace />} />
          <Route path="liste" element={<GamesPage />} />
          <Route path="liste/neu" element={<GameFormPage />} />
          <Route path="liste/:gameId" element={<GameFormPage />} />
          <Route path="statistik" element={<GameStatsPage />} />
        </Route>
        <Route
          path="jahr"
          element={
            <SubTabs
              title="Jahresübersicht"
              tabs={[
                { to: 'eintragungen', label: 'Eintragungen' },
                { to: 'statistik', label: 'Statistiken' },
              ]}
            />
          }
        >
          <Route index element={<Navigate to="eintragungen" replace />} />
          <Route path="eintragungen" element={<YearEntriesPage />} />
          <Route path="statistik" element={<YearStatsPage />} />
        </Route>
        <Route
          path="einstellungen"
          element={
            <Page title="Einstellungen">
              <SettingsPage />
            </Page>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
