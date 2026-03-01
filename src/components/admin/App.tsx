import { useState, useEffect, useCallback } from 'react';
import Login from './Login';
import PostList from './PostList';
import PostEditor from './PostEditor';

type Route = { page: 'list' } | { page: 'new' } | { page: 'edit'; slug: string };

function parseHash(): Route {
  const hash = window.location.hash.slice(1);
  if (hash.startsWith('/edit/')) {
    return { page: 'edit', slug: hash.slice(6) };
  }
  if (hash === '/new') {
    return { page: 'new' };
  }
  return { page: 'list' };
}

export default function App() {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem('admin_token'));
  const [route, setRoute] = useState<Route>(parseHash);

  const navigate = useCallback((hash: string) => {
    window.location.hash = hash;
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleLogin = (newToken: string) => {
    localStorage.setItem('admin_token', newToken);
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('admin_token');
    setToken(null);
    navigate('/');
  };

  if (!token) {
    return (
      <div className="admin">
        <Login onLogin={handleLogin} />
      </div>
    );
  }

  return (
    <div className="admin">
      <div className="admin-header">
        <h1>Post Suspenders Admin</h1>
        <button onClick={handleLogout}>Log out</button>
      </div>
      {route.page === 'list' && <PostList token={token} navigate={navigate} />}
      {route.page === 'new' && <PostEditor token={token} navigate={navigate} />}
      {route.page === 'edit' && (
        <PostEditor token={token} navigate={navigate} slug={route.slug} />
      )}
    </div>
  );
}
