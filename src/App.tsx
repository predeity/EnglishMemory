import { useEffect, useState } from 'react';
import Home from './views/Home';
import Study from './views/Study';
import Test from './views/Test';
import History from './views/History';

export type Route =
  | { name: 'home' }
  | { name: 'study'; id: number }
  | { name: 'test'; id: number }
  | { name: 'history' };

function parse(hash: string): Route {
  const [, name, id] = hash.replace(/^#/, '').split('/');
  if (name === 'study' && id) return { name: 'study', id: Number(id) };
  if (name === 'test' && id) return { name: 'test', id: Number(id) };
  if (name === 'history') return { name: 'history' };
  return { name: 'home' };
}

export function go(r: Route) {
  location.hash = r.name === 'home' ? '' : r.name === 'history' ? '/history' : `/${r.name}/${r.id}`;
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parse(location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parse(location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  switch (route.name) {
    case 'study':
      return <Study key={route.id} id={route.id} />;
    case 'test':
      return <Test key={route.id} id={route.id} />;
    case 'history':
      return <History />;
    default:
      return <Home />;
  }
}
