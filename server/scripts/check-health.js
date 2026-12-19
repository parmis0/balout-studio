/** Exits with 1 when the server or its database does not answer. The Docker image runs this. */
const { PORT = 3000 } = process.env;

const isHealthy = await fetch(`http://127.0.0.1:${PORT}/api/health`, {
  signal: AbortSignal.timeout(4000),
}).then(
  (response) => response.ok,
  () => false,
);
process.exitCode = isHealthy ? 0 : 1;
