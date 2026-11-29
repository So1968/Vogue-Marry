try {
  for (const [route, service] of [
    ["/api/health", "vogue-marry-local-backend"],
    ["/api/transcription/health", "vogue-marry-transcription"],
  ]) {
    const response = await fetch("http://127.0.0.1:5173" + route, { signal: AbortSignal.timeout(20000) });
    if (!response.ok) process.exit(1);
    const body = await response.json();
    if (body.status !== "ok" || body.service !== service) process.exit(1);
    if (route.includes("transcription") && body.localEngineReady !== true) process.exit(1);
  }
} catch {
  process.exit(1);
}
