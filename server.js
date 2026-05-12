const http = require("node:http");
const crypto = require("node:crypto");
const fs = require("node:fs/promises");
const path = require("node:path");

const root = __dirname;
const port = Number(process.env.PORT || 3000);
const contentFile = process.env.CONTENT_FILE || path.join(root, "data", "content.json");
const editPassword = process.env.EDIT_PASSWORD || "";
const editPasswordHash =
  process.env.EDIT_PASSWORD_HASH ||
  "90e3ebdb132826b1d5ebf405ac207cdfbf9285f8377dc2e9dd57de312dc79800";
const maxBodySize = 1024 * 1024;
const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};
const blockedSegments = new Set([
  ".git",
  "data",
  "node_modules",
  "server.js",
  "package.json",
  "package-lock.json",
  "Dockerfile",
  ".dockerignore",
]);

const sendJson = (response, statusCode, payload) => {
  response.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(payload));
};

const readRequestBody = (request) =>
  new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > maxBodySize) {
        reject(new Error("Το αίτημα είναι πολύ μεγάλο."));
        request.destroy();
      }
    });

    request.on("end", () => {
      if (!body) {
        resolve({});
        return;
      }

      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error("Μη έγκυρα δεδομένα."));
      }
    });
  });

const readContent = async () => {
  try {
    const data = await fs.readFile(contentFile, "utf8");
    return JSON.parse(data);
  } catch (error) {
    if (error.code === "ENOENT") {
      return {};
    }
    throw error;
  }
};

const validatePassword = (password) => {
  if (!editPassword && !editPasswordHash) {
    return "Δεν έχει οριστεί κωδικός επεξεργασίας στον server.";
  }

  const isValid = editPassword
    ? password === editPassword
    : crypto.createHash("sha256").update(password || "").digest("hex") === editPasswordHash;

  if (!isValid) {
    return "Λάθος κωδικός επεξεργασίας.";
  }
  return "";
};

const validateContent = (content) => {
  if (!content || typeof content !== "object" || Array.isArray(content)) {
    return "Τα κείμενα δεν έχουν σωστή μορφή.";
  }

  for (const [key, value] of Object.entries(content)) {
    if (!/^[a-z0-9-]+$/i.test(key) || typeof value !== "string" || value.length > 5000) {
      return "Κάποιο κείμενο δεν μπορεί να αποθηκευτεί.";
    }
  }

  return "";
};

const saveContent = async (content) => {
  await fs.mkdir(path.dirname(contentFile), { recursive: true });
  const tempFile = `${contentFile}.tmp`;
  await fs.writeFile(tempFile, JSON.stringify(content, null, 2), "utf8");
  await fs.rename(tempFile, contentFile);
};

const deleteContent = async () => {
  try {
    await fs.unlink(contentFile);
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }
  }
};

const handleApi = async (request, response) => {
  if (request.url !== "/api/content") {
    sendJson(response, 404, { message: "Δεν βρέθηκε." });
    return;
  }

  if (request.method === "GET") {
    sendJson(response, 200, await readContent());
    return;
  }

  if (request.method === "POST") {
    const body = await readRequestBody(request);
    const passwordError = validatePassword(body.password);
    if (passwordError) {
      sendJson(response, 401, { message: passwordError });
      return;
    }

    const contentError = validateContent(body.content);
    if (contentError) {
      sendJson(response, 400, { message: contentError });
      return;
    }

    await saveContent(body.content);
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "DELETE") {
    const body = await readRequestBody(request);
    const passwordError = validatePassword(body.password);
    if (passwordError) {
      sendJson(response, 401, { message: passwordError });
      return;
    }

    await deleteContent();
    sendJson(response, 200, { ok: true });
    return;
  }

  sendJson(response, 405, { message: "Η μέθοδος δεν υποστηρίζεται." });
};

const serveStatic = async (request, response) => {
  const url = new URL(request.url, "http://localhost");
  const pathname = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const filePath = path.normalize(path.join(root, pathname));
  const relativePath = path.relative(root, filePath);
  const segments = relativePath.split(path.sep);

  if (relativePath.startsWith("..") || segments.some((segment) => blockedSegments.has(segment))) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }

  try {
    const data = await fs.readFile(filePath);
    response.writeHead(200, {
      "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream",
    });
    response.end(data);
  } catch (error) {
    if (!path.extname(filePath)) {
      const index = await fs.readFile(path.join(root, "index.html"));
      response.writeHead(200, { "Content-Type": mimeTypes[".html"] });
      response.end(index);
      return;
    }

    response.writeHead(404);
    response.end("Not found");
  }
};

http
  .createServer(async (request, response) => {
    try {
      if (request.url.startsWith("/api/")) {
        await handleApi(request, response);
        return;
      }

      await serveStatic(request, response);
    } catch (error) {
      sendJson(response, 500, { message: error.message || "Σφάλμα server." });
    }
  })
  .listen(port, "0.0.0.0", () => {
    console.log(`Digital Growth Plan server listening on ${port}`);
  });
