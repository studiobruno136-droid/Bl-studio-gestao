const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...headers },
  });
}

function getCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

async function authenticate(request, env) {
  const authorization = request.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return null;

  const response = await fetch(new URL("/auth/v1/user", env.SUPABASE_URL), {
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: authorization,
    },
  });
  if (!response.ok) return null;

  const user = await response.json();
  return user?.id ? user : null;
}

async function ownsVariant(request, env, user, variantId) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(variantId)) {
    return false;
  }

  const url = new URL("/rest/v1/product_variants", env.SUPABASE_URL);
  url.search = new URLSearchParams({
    id: `eq.${variantId}`,
    user_id: `eq.${user.id}`,
    select: "id",
    limit: "1",
  }).toString();

  const response = await fetch(url, {
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: request.headers.get("Authorization"),
    },
  });
  if (!response.ok) return false;
  const rows = await response.json();
  return Array.isArray(rows) && rows.length === 1;
}

function encodeKey(key) {
  return key.split("/").map(encodeURIComponent).join("/");
}

async function handleUpload(request, env, cors) {
  const user = await authenticate(request, env);
  if (!user) return json({ error: "Sessão inválida ou expirada." }, 401, cors);

  const contentLength = Number(request.headers.get("Content-Length") || 0);
  if (contentLength > MAX_FILE_SIZE + 1024 * 1024) {
    return json({ error: "Arquivo excede o limite de 50 MB." }, 413, cors);
  }

  let form;
  try {
    form = await request.formData();
  } catch {
    return json({ error: "Envie um formulário multipart válido." }, 400, cors);
  }

  const file = form.get("file");
  const variantId = String(form.get("variantId") || "");
  if (!(file instanceof File)) return json({ error: "Arquivo não informado." }, 400, cors);
  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    return json({ error: "Arquivo vazio ou maior que 50 MB." }, 413, cors);
  }
  if (!ALLOWED_TYPES.has(file.type)) {
    return json({ error: "Formato não permitido. Use JPG, PNG ou WebP." }, 415, cors);
  }
  if (!(await ownsVariant(request, env, user, variantId))) {
    return json({ error: "Variação não encontrada ou sem permissão." }, 403, cors);
  }

  const extension = ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" })[file.type];
  const key = `${user.id}/${variantId}/${crypto.randomUUID()}.${extension}`;
  await env.BLSTUDIO_IMAGES.put(key, file.stream(), {
    httpMetadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable" },
    customMetadata: { userId: user.id, variantId },
  });

  const publicUrl = `${new URL(request.url).origin}/public/${encodeKey(key)}`;
  return json({ key, url: publicUrl }, 201, cors);
}

async function handleDelete(request, env, cors) {
  const user = await authenticate(request, env);
  if (!user) return json({ error: "Sessão inválida ou expirada." }, 401, cors);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Corpo JSON inválido." }, 400, cors);
  }

  const key = String(body?.key || "");
  const variantId = String(body?.variantId || "");
  if (!key.startsWith(`${user.id}/${variantId}/`) || key.includes("..") ||
      !(await ownsVariant(request, env, user, variantId))) {
    return json({ error: "Arquivo ou variação sem permissão." }, 403, cors);
  }

  const object = await env.BLSTUDIO_IMAGES.get(key);
  if (!object) return json({ error: "Arquivo não encontrado." }, 404, cors);
  if (object.customMetadata?.userId !== user.id ||
      object.customMetadata?.variantId !== variantId) {
    return json({ error: "Arquivo não pertence a esta conta/variação." }, 403, cors);
  }

  await env.BLSTUDIO_IMAGES.delete(key);
  return json({ success: true }, 200, cors);
}

async function handlePublicImage(request, env, key) {
  if (!key || key.includes("..")) return new Response("Not found", { status: 404 });
  const object = await env.BLSTUDIO_IMAGES.get(key);
  if (!object) return new Response("Not found", { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("ETag", object.httpEtag);
  headers.set("Cache-Control", "public, max-age=31536000, immutable");
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("X-Content-Type-Options", "nosniff");
  if (request.method === "HEAD") return new Response(null, { headers });
  return new Response(object.body, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Endpoint público e somente de leitura para monitoramento do Worker.
    // Não exige Origin, autenticação nem acesso a objetos do bucket.
    if (url.pathname === "/health" && request.method === "GET") {
      return json({
        status: "ok",
        service: "bl-studio-images",
        r2Configured: Boolean(env.BLSTUDIO_IMAGES),
      });
    }

    if (url.pathname.startsWith("/public/") && ["GET", "HEAD"].includes(request.method)) {
      let key;
      try {
        key = url.pathname.slice("/public/".length).split("/").map(decodeURIComponent).join("/");
      } catch {
        return new Response("Bad request", { status: 400 });
      }
      return handlePublicImage(request, env, key);
    }

    const cors = getCorsHeaders(request, env);
    if (request.method === "OPTIONS") {
      if (!cors) return new Response(null, { status: 403 });
      return new Response(null, { status: 204, headers: cors });
    }
    if (!cors) return json({ error: "Origem não autorizada." }, 403);

    if (url.pathname === "/api/upload" && request.method === "POST") {
      return handleUpload(request, env, cors);
    }
    if (url.pathname === "/api/images" && request.method === "DELETE") {
      return handleDelete(request, env, cors);
    }
    return json({ error: "Rota não encontrada." }, 404, cors);
  },
};
