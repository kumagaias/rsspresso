#!/usr/bin/env python3
"""Capture one browser tab or application window through the browser share picker."""

from __future__ import annotations

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import threading


PAGE = r"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Web demo capture</title>
<style>
  :root { color-scheme: light; font: 16px/1.5 system-ui, sans-serif; }
  body { max-width: 680px; margin: 12vh auto; padding: 0 24px; color: #17211c; }
  h1 { font-size: 2rem; margin-bottom: .4rem; }
  button { border: 0; border-radius: 8px; padding: 12px 18px; margin: 12px 8px 0 0;
    background: #176b49; color: white; font: inherit; cursor: pointer; }
  button:disabled { opacity: .5; cursor: default; }
  #status { margin-top: 24px; padding: 14px; background: #eef4ef; border-radius: 8px; }
</style>
<h1>Browser tab capture</h1>
<p>Start capture, then choose only the __SOURCE__ in Chrome’s share picker.
The recording stops automatically and saves locally.</p>
<button id="start">Start __SECONDS__-second capture</button>
<button id="stop" disabled>Stop and save</button>
<p id="status" role="status">Ready. No screen is being shared.</p>
<script>
const seconds = __SECONDS__;
const startButton = document.querySelector('#start');
const stopButton = document.querySelector('#stop');
const status = document.querySelector('#status');
let recorder, stream, timer, startedAt;
const chunks = [];

function stopCapture() {
  if (recorder?.state === 'recording') recorder.stop();
}

startButton.addEventListener('click', async () => {
  startButton.disabled = true;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: { ideal: 30, max: 30 } }, audio: false
    });
    const mimeType = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm']
      .find(type => MediaRecorder.isTypeSupported(type));
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    recorder.addEventListener('dataavailable', event => {
      if (event.data.size) chunks.push(event.data);
    });
    recorder.addEventListener('stop', async () => {
      clearInterval(timer);
      stopButton.disabled = true;
      status.textContent = 'Saving the local recording…';
      const blob = new Blob(chunks, { type: recorder.mimeType || 'video/webm' });
      try {
        const response = await fetch('/capture', {
          method: 'POST', headers: { 'Content-Type': blob.type }, body: blob
        });
        if (!response.ok) throw new Error(await response.text());
        status.textContent = `Saved locally (${(blob.size / 1048576).toFixed(1)} MB).`;
      } catch (error) {
        status.textContent = `Could not save: ${error.message}`;
        startButton.disabled = false;
      } finally {
        stream.getTracks().forEach(track => track.stop());
      }
    }, { once: true });
    stream.getVideoTracks()[0].addEventListener('ended', stopCapture, { once: true });
    recorder.start(1000);
    startedAt = Date.now();
    stopButton.disabled = false;
    status.textContent = `Recording the selected tab. ${seconds} seconds maximum.`;
    timer = setInterval(() => {
      const left = Math.max(0, seconds - Math.floor((Date.now() - startedAt) / 1000));
      status.textContent = `Recording the selected tab. ${left} seconds remaining.`;
    }, 1000);
    setTimeout(stopCapture, seconds * 1000);
  } catch (error) {
    status.textContent = `Capture was not started: ${error.message}`;
    startButton.disabled = false;
  }
});
stopButton.addEventListener('click', stopCapture);
</script>
</html>
"""


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("capture.webm"))
    parser.add_argument("--seconds", type=int, default=158)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument(
        "--source-label",
        choices=("project website tab", "Terminal window"),
        default="project website tab",
        help="Describe the one tab or application window to select in the share picker",
    )
    args = parser.parse_args()
    if not 1 <= args.seconds <= 600:
        parser.error("--seconds must be between 1 and 600")
    if args.output.exists():
        parser.error(f"output already exists; choose another path: {args.output}")

    output = args.output.expanduser().resolve()
    output.parent.mkdir(parents=True, exist_ok=True)

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path not in ("/", "/index.html"):
                self.send_error(404)
                return
            body = PAGE.replace("__SECONDS__", str(args.seconds)).replace("__SOURCE__", args.source_label).encode()
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            self.wfile.write(body)

        def do_POST(self) -> None:
            if self.path != "/capture":
                self.send_error(404)
                return
            try:
                size = int(self.headers.get("Content-Length", "0"))
            except ValueError:
                self.send_error(400, "Invalid Content-Length")
                return
            if size <= 0 or size > 500 * 1024 * 1024:
                self.send_error(413, "Capture must be between 1 byte and 500 MB")
                return
            if output.exists():
                self.send_error(409, f"Output already exists: {output}")
                return
            temporary = output.with_suffix(output.suffix + ".part")
            temporary.write_bytes(self.rfile.read(size))
            temporary.replace(output)
            message = f"Saved {output} ({size} bytes)".encode()
            self.send_response(201)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Length", str(len(message)))
            self.end_headers()
            self.wfile.write(message)
            print(message.decode(), flush=True)
            threading.Thread(target=self.server.shutdown, daemon=True).start()

        def log_message(self, _format: str, *_args: object) -> None:
            return

    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Open http://127.0.0.1:{args.port}/ and choose the project tab only.", flush=True)
    print(f"Capture limit: {args.seconds}s; local output: {output}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
