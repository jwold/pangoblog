import { useState, useEffect } from 'react';

interface Post {
  slug: string;
  sha: string;
  title: string;
  date: string | null;
  tags: string[];
  draft: boolean;
}

interface Props {
  token: string;
  navigate: (hash: string) => void;
}

export default function PostList({ token, navigate }: Props) {
  const [posts, setPosts] = useState<Post[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchPosts();
  }, []);

  async function fetchPosts() {
    try {
      const res = await fetch('/api/posts', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.status === 401) {
        localStorage.removeItem('admin_token');
        window.location.reload();
        return;
      }

      if (!res.ok) throw new Error('Failed to load posts');

      const data = await res.json();
      setPosts(data);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete(post: Post) {
    if (!confirm(`Delete "${post.title}"? This cannot be undone.`)) return;

    try {
      const res = await fetch(`/api/posts/${post.slug}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sha: post.sha }),
      });

      if (!res.ok) throw new Error('Delete failed');

      setPosts((prev) => prev.filter((p) => p.slug !== post.slug));
    } catch (err: any) {
      alert(err.message);
    }
  }

  function formatDate(date: string | null): string {
    if (!date) return '\u2014';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  }

  if (loading) return <p className="loading">Loading posts&hellip;</p>;
  if (error) return <p className="error">{error}</p>;

  return (
    <>
      <div style={{ marginBottom: '1rem' }}>
        <button className="primary" onClick={() => navigate('/new')}>
          New Post
        </button>
      </div>
      {posts.length === 0 ? (
        <p>No posts yet. Create your first one.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Title</th>
              <th>Date</th>
              <th>Status</th>
              <th>Tags</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {posts.map((post) => (
              <tr key={post.slug} onClick={() => navigate(`/edit/${post.slug}`)}>
                <td>{post.title}</td>
                <td>{formatDate(post.date)}</td>
                <td>
                  <span className={`status-badge ${post.draft ? 'draft' : 'published'}`}>
                    {post.draft ? 'Draft' : 'Published'}
                  </span>
                </td>
                <td>{post.tags.join(', ')}</td>
                <td>
                  <button
                    className="danger"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(post);
                    }}
                  >
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
