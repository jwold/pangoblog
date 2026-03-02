import { useState, useEffect } from 'react';
import { marked } from 'marked';
import TagInput from './TagInput';

interface Props {
  token: string;
  navigate: (hash: string) => void;
  slug?: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export default function PostEditor({ token, navigate, slug }: Props) {
  const isEditing = Boolean(slug);

  const [title, setTitle] = useState('');
  const [postSlug, setPostSlug] = useState('');
  const [content, setContent] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [draft, setDraft] = useState(false);
  const [sha, setSha] = useState('');
  const [autoSlug, setAutoSlug] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(isEditing);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!slug) return;

    async function loadPost() {
      try {
        const res = await fetch(`/api/posts/${slug}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) throw new Error('Failed to load post');

        const data = await res.json();
        setTitle(data.title);
        setPostSlug(data.slug);
        setContent(data.content);
        setExcerpt(data.excerpt ?? '');
        setTags(data.tags ?? []);
        setDraft(data.draft ?? false);
        setSha(data.sha);
        setAutoSlug(false);
      } catch (err: any) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }

    loadPost();
  }, [slug, token]);

  function handleTitleChange(value: string) {
    setTitle(value);
    if (autoSlug) {
      setPostSlug(slugify(value));
    }
  }

  async function handleSave() {
    if (!title.trim() || !postSlug.trim()) {
      setError('Title and slug are required');
      return;
    }

    setSaving(true);
    setError('');

    const today = new Date().toISOString().split('T')[0];
    const payload = {
      slug: postSlug,
      title,
      date: today,
      excerpt: excerpt || undefined,
      tags,
      draft,
      content,
      sha: isEditing ? sha : undefined,
    };

    try {
      const method = isEditing ? 'PUT' : 'POST';
      const res = await fetch('/api/posts', {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Save failed');
      }

      navigate('/');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function handlePreview() {
    const html = marked(content) as string;
    const previewWindow = window.open('', '_blank');
    if (!previewWindow) return;

    previewWindow.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Preview: ${title}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
      color: #1a1a1a;
      background: #fff;
      line-height: 1.7;
      max-width: 65ch;
      margin: 0 auto;
      padding: 2rem 1rem;
    }
    @media (prefers-color-scheme: dark) {
      body { color: #e5e5e5; background: #111; }
      a { color: #6b9eff; }
      pre, code { background: #1a1a1a; }
    }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.5em; margin-bottom: 0.5em; }
    h1 { font-size: 2rem; margin-top: 0; }
    h2 { font-size: 1.5rem; }
    h3 { font-size: 1.25rem; }
    p { margin-bottom: 1em; }
    a { color: #1a56db; text-decoration: none; }
    a:hover { text-decoration: underline; }
    ul, ol { padding-left: 1.5em; margin-bottom: 1em; }
    li { margin-bottom: 0.25em; }
    blockquote { border-left: 3px solid #e5e5e5; padding-left: 1rem; color: #666; margin-bottom: 1em; }
    code { font-family: 'SF Mono', SFMono-Regular, Consolas, 'Liberation Mono', Menlo, monospace; font-size: 0.875em; background: #f5f5f5; padding: 0.15em 0.35em; border-radius: 3px; }
    pre { background: #f5f5f5; padding: 1rem; border-radius: 6px; overflow-x: auto; margin-bottom: 1em; }
    pre code { background: none; padding: 0; font-size: 0.85em; }
    img { max-width: 100%; height: auto; border-radius: 4px; }
    hr { border: none; border-top: 1px solid #e5e5e5; margin: 2rem 0; }
    .meta { color: #666; font-size: 0.875rem; margin-bottom: 2rem; }
  </style>
</head>
<body>
  <article>
    <h1>${title}</h1>
    <p class="meta">${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}</p>
    ${html}
  </article>
</body>
</html>`);
    previewWindow.document.close();
  }

  if (loading) return <p className="loading">Loading&hellip;</p>;

  return (
    <>
      <div className="field-row">
        <div className="field">
          <label htmlFor="title">Title</label>
          <input
            id="title"
            type="text"
            value={title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Post title"
            autoFocus
          />
        </div>

        <div className="field">
          <label htmlFor="slug">Slug</label>
          <input
            id="slug"
            type="text"
            value={postSlug}
            onChange={(e) => {
              setAutoSlug(false);
              setPostSlug(e.target.value);
            }}
            placeholder="post-slug"
            disabled={isEditing}
          />
        </div>
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="excerpt">Excerpt</label>
          <input
            id="excerpt"
            type="text"
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            placeholder="Brief description for previews and SEO"
          />
        </div>

        <div className="field">
          <label>Tags</label>
          <TagInput tags={tags} onChange={setTags} />
        </div>
      </div>

      <div className="field">
        <label htmlFor="content">Content (Markdown)</label>
        <textarea
          id="content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write your post in markdown..."
        />
      </div>

      <div className="field">
        <label>
          <input
            type="checkbox"
            checked={draft}
            onChange={(e) => setDraft(e.target.checked)}
            style={{ marginRight: '0.5em' }}
          />
          Save as draft
        </label>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="btn-row">
        <button className="primary" onClick={handleSave} disabled={saving}>
          {saving ? 'Saving\u2026' : isEditing ? 'Update' : 'Publish'}
        </button>
        <button onClick={handlePreview}>Preview</button>
        <button onClick={() => navigate('/')}>Cancel</button>
      </div>
    </>
  );
}
