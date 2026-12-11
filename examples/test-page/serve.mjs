// Serves the manual test page at http://localhost:8080 (or the port given): node examples/test-page/serve.mjs [port]
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const port = Number(process.argv[2] ?? 8080);
const files = { "/": ["index.html", "text/html"], "/page.js": ["page.js", "text/javascript"] };

createServer(async (request, response) => {
  const file = files[new URL(request.url, "http://localhost").pathname];
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": `${file[1]}; charset=utf-8` });
  response.end(await readFile(new URL(file[0], import.meta.url)));
}).listen(port, "127.0.0.1", () => console.log(`PWC test page: http://localhost:${port}`));
