import { jwtVerify } from 'jose';
import matter from 'gray-matter';
import type { Context } from '@netlify/functions';

const BLOG_PATH = 'src/content/blog';

function jsonResponse(status: number, body: unknown) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

async function verifyAuth(req: Request): Promise<boolean> {
  const auth = req.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return false;

  const token = auth.slice(7);
  const secret = new TextEncoder().encode(process.env.JWT_SECRET);

  try {
    await jwtVerify(token, secret);
    return true;
  } catch {
    return false;
  }
}

function githubHeaders() {
  return {
    Authorization: `token ${process.env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github.v3+json',
    'Content-Type': 'application/json',
  };
}

function githubApiUrl(path?: string): string {
  const repo = process.env.GITHUB_REPO;
  const base = `https://api.github.com/repos/${repo}/contents/${BLOG_PATH}`;
  return path ? `${base}/${path}` : base;
}

interface GitHubFile {
  name: string;
  path: string;
  sha: string;
  download_url: string;
}

async function listPosts() {
  const res = await fetch(githubApiUrl(), { headers: githubHeaders() });
  if (!res.ok) {
    const err = await res.text();
    return jsonResponse(res.status, { error: `GitHub API error: ${err}` });
  }

  const files: GitHubFile[] = await res.json();
  const mdFiles = files.filter((f) => f.name.endsWith('.md'));

  const posts = await Promise.all(
    mdFiles.map(async (file) => {
      const contentRes = await fetch(file.download_url);
      const raw = await contentRes.text();
      const { data } = matter(raw);
      return {
        slug: file.name.replace(/\.md$/, ''),
        sha: file.sha,
        title: data.title ?? file.name,
        date: data.date ?? null,
        excerpt: data.excerpt ?? '',
        tags: data.tags ?? [],
        draft: data.draft ?? false,
      };
    }),
  );

  posts.sort((a, b) => {
    if (!a.date || !b.date) return 0;
    return new Date(b.date).valueOf() - new Date(a.date).valueOf();
  });

  return jsonResponse(200, posts);
}

async function getPost(slug: string) {
  const filename = slug.endsWith('.md') ? slug : `${slug}.md`;
  const res = await fetch(githubApiUrl(filename), { headers: githubHeaders() });

  if (!res.ok) {
    return jsonResponse(res.status, { error: 'Post not found' });
  }

  const file = await res.json();
  const content = Buffer.from(file.content, 'base64').toString('utf-8');
  const { data, content: body } = matter(content);

  return jsonResponse(200, {
    slug: filename.replace(/\.md$/, ''),
    sha: file.sha,
    title: data.title ?? '',
    date: data.date ?? null,
    excerpt: data.excerpt ?? '',
    tags: data.tags ?? [],
    draft: data.draft ?? false,
    content: body.trim(),
  });
}

interface PostPayload {
  slug: string;
  title: string;
  date: string;
  excerpt?: string;
  tags?: string[];
  draft?: boolean;
  content: string;
  sha?: string;
}

function buildMarkdown(payload: PostPayload): string {
  const frontmatter: Record<string, unknown> = {
    title: payload.title,
    date: payload.date,
  };
  if (payload.excerpt) frontmatter.excerpt = payload.excerpt;
  if (payload.tags && payload.tags.length > 0) frontmatter.tags = payload.tags;
  if (payload.draft) frontmatter.draft = true;

  const fm = matter.stringify('', frontmatter).trim();
  return `${fm}\n\n${payload.content}\n`;
}

async function createPost(payload: PostPayload) {
  const filename = `${payload.slug}.md`;
  const markdown = buildMarkdown(payload);
  const encoded = Buffer.from(markdown).toString('base64');

  const res = await fetch(githubApiUrl(filename), {
    method: 'PUT',
    headers: githubHeaders(),
    body: JSON.stringify({
      message: `Add post: ${payload.title}`,
      content: encoded,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return jsonResponse(res.status, { error: `GitHub API error: ${err}` });
  }

  const result = await res.json();
  return jsonResponse(201, { slug: payload.slug, sha: result.content.sha });
}

async function updatePost(payload: PostPayload) {
  if (!payload.sha) {
    return jsonResponse(400, { error: 'SHA required for update' });
  }

  const filename = `${payload.slug}.md`;
  const markdown = buildMarkdown(payload);
  const encoded = Buffer.from(markdown).toString('base64');

  const res = await fetch(githubApiUrl(filename), {
    method: 'PUT',
    headers: githubHeaders(),
    body: JSON.stringify({
      message: `Update post: ${payload.title}`,
      content: encoded,
      sha: payload.sha,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return jsonResponse(res.status, { error: `GitHub API error: ${err}` });
  }

  const result = await res.json();
  return jsonResponse(200, { slug: payload.slug, sha: result.content.sha });
}

async function deletePost(slug: string, sha: string) {
  const filename = `${slug}.md`;

  const res = await fetch(githubApiUrl(filename), {
    method: 'DELETE',
    headers: githubHeaders(),
    body: JSON.stringify({
      message: `Delete post: ${slug}`,
      sha,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    return jsonResponse(res.status, { error: `GitHub API error: ${err}` });
  }

  return jsonResponse(200, { deleted: true });
}

export default async function handler(req: Request, _context: Context) {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (!(await verifyAuth(req))) {
    return jsonResponse(401, { error: 'Unauthorized' });
  }

  const url = new URL(req.url);
  const pathParts = url.pathname.replace(/^\/api\/posts\/?/, '').split('/').filter(Boolean);
  const slug = pathParts[0] ?? null;

  switch (req.method) {
    case 'GET':
      return slug ? getPost(slug) : listPosts();

    case 'POST': {
      const body = await req.json();
      return createPost(body);
    }

    case 'PUT': {
      const body = await req.json();
      return updatePost(body);
    }

    case 'DELETE': {
      if (!slug) return jsonResponse(400, { error: 'Slug required' });
      const { sha } = await req.json();
      if (!sha) return jsonResponse(400, { error: 'SHA required' });
      return deletePost(slug, sha);
    }

    default:
      return jsonResponse(405, { error: 'Method not allowed' });
  }
}
