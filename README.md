# Static Speedtest Web (Nginx)

A complete static web speed test project (HTML + CSS + JavaScript) inspired by speedtest.net style.

## Project Structure

```text
speedtest/
 ├── index.html
 ├── style.css
 ├── speedtest.js
 ├── nodes.json
 ├── nginx.conf.example
 └── README.md
```

## Features

- Speedtest-like UI (start button + circular speed meter + progress graph)
- Real-time download speed display (Mbps)
- Multi-node selection via `nodes.json`
- Latency test (ping simulation with `fetch + Range`)
- Automatic node selection by lowest measured latency
- IPv4 / IPv6 capability indicator
- Fully static deployment (no backend required)

## Quick Deploy on Nginx

1. Upload all project files to a web root, e.g.:
   - `/var/www/speedtest`
2. Add Nginx server config:
   - Copy/adapt `nginx.conf.example` to `/etc/nginx/conf.d/speedtest.conf`
3. Validate and reload Nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

4. Open `http://your-domain/`

## Configure Nodes

Edit `nodes.json`:

```json
[
  { "name": "Tokyo AWS", "url": "https://tokyo.example.com/1G.bin" },
  { "name": "Singapore AWS", "url": "https://sg.example.com/1G.bin" },
  { "name": "Los Angeles", "url": "https://la.example.com/1G.bin" }
]
```

### Add New Server Node

Add a new object to the array:

```json
{ "name": "Frankfurt", "url": "https://fra.example.com/1G.bin" }
```

Rules:
- URL must be directly downloadable.
- Node server must allow CORS (`Access-Control-Allow-Origin`).
- Node should support Range requests for better latency simulation.

## Test File Generation on Node Servers

Generate `1G.bin`:

```bash
dd if=/dev/zero of=1G.bin bs=1M count=1024
```

Generate `10G.bin`:

```bash
dd if=/dev/zero of=10G.bin bs=1M count=10240
```

Alternative using `fallocate` (faster on many Linux systems):

```bash
fallocate -l 1G 1G.bin
fallocate -l 10G 10G.bin
```

## Recommended Nginx Options for Large Files

Included in `nginx.conf.example`:

- `sendfile on`
- `tcp_nopush on`
- `aio threads`
- `directio`
- `keepalive_timeout / keepalive_requests`

These help improve large binary file transfer efficiency and consistency during speed tests.

## Notes / Limitations

- Browser-based test accuracy can be affected by CORS, TLS, CDN cache, browser throttling, and local device performance.
- "Ping" in browser is simulated latency (HTTP request timing), not ICMP ping.
- IPv4/IPv6 output is capability-oriented in static mode (not authoritative network diagnostics).

