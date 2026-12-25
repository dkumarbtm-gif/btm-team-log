import type { JSX } from 'preact';
import type { Route } from './route';
import { People } from './admin/People';
import { Projects } from './admin/Projects';
import { MyDay } from './my/MyDay';
import { MyWeek } from './my/MyWeek';
import { Inbox } from './my/Inbox';
import { Profile } from './profile/Profile';
import { useSession } from './context';
import { Dashboard } from './team/Dashboard';
import { DepartmentPage } from './team/DepartmentPage';
import { Overdue } from './team/Overdue';
import { PersonPage } from './team/Person';
import { TaskOverview } from './tasks/TaskOverview';
import { TeamToday } from './team/TeamToday';
import { TeamWeek } from './team/TeamWeek';

/** Which screen each route shows. */
export function screenFor(route: Route): JSX.Element {
  switch (route.name) {
    case 'summary': return <MySummary />;
    case 'today': return <MyDay day={route.day} />;
    case 'week': return <MyWeek />;
    case 'inbox': return <Inbox />;
    case 'profile': return <Profile />;
    case 'dashboard': return <Dashboard />;
    case 'department': return <DepartmentPage department={route.department} />;
    case 'team': return <TeamToday />;
    case 'team-week': return <TeamWeek />;
    case 'overdue': return <Overdue />;
    case 'person': return <PersonPage email={route.email} />;
    case 'people': return <People />;
    case 'projects': return <Projects />;
    case 'tasks': return <TaskOverview id={route.id} />;
  }
}

function MySummary() {
  const { me } = useSession();
  return <PersonPage email={me.email} />;
}
